const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { writeAuditLog } = require("./audit.service");
const { logActivity } = require("./activity.service");

/**
 * Recipient audiences are resolved server-side from real relational data —
 * never trusted from the client — so a sender can only ever reach accounts
 * their own role/scope legitimately covers. Only Users with a linked
 * account (Guardian.userId / Student.userId) can receive an in-system
 * delivery row; guardians who never activated a portal login are simply
 * not reachable yet (a real SMS gateway integration is a separate concern
 * this schema doesn't model).
 */
async function resolveRecipientUserIds(label, senderUser) {
  const campusFilter = senderUser.campusId ? { campusId: senderUser.campusId } : {};

  switch (label) {
    case "All Staff": {
      const users = await prisma.user.findMany({
        where: { status: "ACTIVE", role: { shortCode: { in: ["teacher", "accountant", "super_admin"] } }, ...campusFilter },
        select: { id: true },
      });
      return users.map((u) => u.id);
    }
    case "Finance Staff": {
      const users = await prisma.user.findMany({ where: { status: "ACTIVE", role: { shortCode: "accountant" }, ...campusFilter }, select: { id: true } });
      return users.map((u) => u.id);
    }
    case "All Parents": {
      const guardians = await prisma.guardian.findMany({
        where: { userId: { not: null }, students: { some: { status: "ACTIVE", ...campusFilter } } },
        select: { userId: true },
      });
      return guardians.map((g) => g.userId);
    }
    case "Pending Fee Parents":
    case "Overdue Fee Parents": {
      const feeStatus = label === "Pending Fee Parents" ? "PENDING" : "OVERDUE";
      const guardians = await prisma.guardian.findMany({
        where: { userId: { not: null }, students: { some: { status: "ACTIVE", feeStatus, ...campusFilter } } },
        select: { userId: true },
      });
      return guardians.map((g) => g.userId);
    }
    case "Department Staff": {
      const teacher = await prisma.teacher.findUnique({ where: { userId: senderUser.id } });
      if (!teacher) throw AppError.badRequest("Only a teacher can message their department.");
      const users = await prisma.user.findMany({
        where: { status: "ACTIVE", teacherProfile: { departmentId: teacher.departmentId } },
        select: { id: true },
      });
      return users.map((u) => u.id);
    }
    case "Homeroom Class":
    case "My Students":
    case "My Students' Parents": {
      const teacher = await prisma.teacher.findUnique({ where: { userId: senderUser.id } });
      if (!teacher) throw AppError.badRequest("Only a teacher can message their students.");
      const classSections = await prisma.classSection.findMany({ where: { teacherId: teacher.id }, select: { id: true } });
      const classSectionIds = classSections.map((c) => c.id);
      const students = await prisma.student.findMany({
        where: { classSectionId: { in: classSectionIds }, status: "ACTIVE" },
        select: { userId: true, guardian: { select: { userId: true } } },
      });
      if (label === "My Students") {
        return students.map((s) => s.userId).filter(Boolean);
      }
      const guardianUserIds = students.map((s) => s.guardian.userId).filter(Boolean);
      return [...new Set(guardianUserIds)];
    }
    default:
      throw AppError.badRequest(`Unknown recipient audience: "${label}".`);
  }
}

function serializeBroadcast(broadcast) {
  const total = broadcast.deliveries.length;
  const delivered = broadcast.deliveries.filter((d) => d.status === "DELIVERED").length;
  const failed = broadcast.deliveries.filter((d) => d.status === "FAILED").length;
  return {
    id: broadcast.id,
    recipientGroup: broadcast.recipientGroupLabel,
    channel: broadcast.channel,
    body: broadcast.messageBody,
    sentAt: broadcast.sentAt,
    status: failed === total && total > 0 ? "FAILED" : delivered === total && total > 0 ? "DELIVERED" : "PENDING",
    recipientCount: total,
    deliveredCount: delivered,
    failedCount: failed,
  };
}

/**
 * Fans a broadcast out to every resolved recipient as an individual
 * delivery row. Delivery itself is simulated as immediately DELIVERED
 * (there is no real SMS/WhatsApp gateway wired up) — the per-recipient
 * row and status are still real and independently queryable, which is
 * what the dashboard's delivery-rate reporting needs.
 */
async function sendBroadcast(input, senderUser, req) {
  const recipientUserIds = await resolveRecipientUserIds(input.recipientGroupLabel, senderUser);
  if (recipientUserIds.length === 0) {
    throw AppError.badRequest("No recipients found for the selected audience.");
  }

  const broadcast = await prisma.$transaction(async (tx) => {
    const created = await tx.broadcastMessage.create({
      data: {
        senderUserId: senderUser.id,
        recipientGroupLabel: input.recipientGroupLabel,
        recipientFilter: { resolvedUserIds: recipientUserIds },
        channel: input.channel,
        messageBody: input.body,
        campusId: senderUser.campusId ?? null,
      },
    });
    await tx.broadcastRecipientDelivery.createMany({
      data: recipientUserIds.map((recipientUserId) => ({
        broadcastId: created.id,
        recipientUserId,
        channel: input.channel,
        status: "DELIVERED",
        deliveredAt: new Date(),
      })),
    });
    return tx.broadcastMessage.findUnique({ where: { id: created.id }, include: { deliveries: true } });
  });

  await writeAuditLog({
    actorUserId: senderUser.id,
    action: "SEND_BROADCAST",
    entityType: "BroadcastMessage",
    entityId: broadcast.id,
    afterData: { recipientGroupLabel: input.recipientGroupLabel, channel: input.channel, recipientCount: recipientUserIds.length },
    req,
  });
  await logActivity({
    title: "Broadcast Sent",
    detail: `${input.recipientGroupLabel} (${recipientUserIds.length} recipients) via ${input.channel}.`,
    icon: "megaphone",
    actorUserId: senderUser.id,
    campusId: senderUser.campusId,
    relatedBroadcastId: broadcast.id,
  });

  return serializeBroadcast(broadcast);
}

async function listBroadcasts(query, campusScope) {
  const where = { ...(campusScope ? { campusId: campusScope } : {}) };
  const [rows, total] = await Promise.all([
    prisma.broadcastMessage.findMany({
      where,
      include: { deliveries: true },
      orderBy: { sentAt: "desc" },
      ...toPrismaPage(query),
    }),
    prisma.broadcastMessage.count({ where }),
  ]);
  return { data: rows.map(serializeBroadcast), meta: buildMeta(query, total) };
}

// ---------------------------------------------------------------------------
// Direct 1:1 contact messages (profile page "Contact Guardian"/"Contact Teacher")
// ---------------------------------------------------------------------------

function serializeContactMessage(msg) {
  return {
    id: msg.id,
    senderUserId: msg.senderUserId,
    recipientUserId: msg.recipientUserId,
    channel: msg.channel,
    body: msg.body,
    status: msg.status,
    sentAt: msg.sentAt,
  };
}

const senderNameInclude = {
  role: { select: { name: true } },
  studentProfile: { select: { name: true } },
  teacherProfile: { select: { name: true } },
  guardianProfile: { select: { name: true } },
};

function resolveDisplayName(user) {
  return user.studentProfile?.name ?? user.teacherProfile?.name ?? user.guardianProfile?.name ?? user.email;
}

/**
 * A student/parent's "Contact School Office" box needs a single concrete
 * recipient, not an audience label — resolved server-side (never trusted
 * from the client) to the campus's Super Admin, falling back to any
 * Accountant if no Super Admin is scoped to this campus.
 */
async function getOfficeContact(campusId) {
  const campusFilter = campusId ? { campusId } : {};
  const admin =
    (await prisma.user.findFirst({ where: { status: "ACTIVE", role: { shortCode: "super_admin" }, ...campusFilter }, include: senderNameInclude })) ??
    (await prisma.user.findFirst({ where: { status: "ACTIVE", role: { shortCode: "accountant" }, ...campusFilter }, include: senderNameInclude }));
  if (!admin) return null;
  return { userId: admin.id, name: resolveDisplayName(admin), role: admin.role.name };
}

/** A user's received 1:1 contact messages — the "Inbox" view for roles
 * without their own broadcast-composing permission (student/parent). */
async function listMyMessages(userId) {
  const messages = await prisma.contactMessage.findMany({
    where: { recipientUserId: userId },
    orderBy: { sentAt: "desc" },
    take: 50,
  });
  const senderIds = [...new Set(messages.map((m) => m.senderUserId))];
  const senders = senderIds.length
    ? await prisma.user.findMany({ where: { id: { in: senderIds } }, include: senderNameInclude })
    : [];
  const senderMap = new Map(senders.map((s) => [s.id, s]));

  return messages.map((m) => {
    const sender = senderMap.get(m.senderUserId);
    return {
      id: m.id,
      fromName: sender ? resolveDisplayName(sender) : "Unknown Sender",
      fromRole: sender?.role.name ?? "",
      body: m.body,
      channel: m.channel,
      status: m.status,
      sentAt: m.sentAt,
    };
  });
}

/** A user's own broadcast deliveries — e.g. a teacher's "Notifications"
 * page showing every campus-wide/department announcement actually sent to
 * them, alongside their 1:1 Inbox (listMyMessages). Distinct from
 * listMyMessages: broadcasts are one-to-many (BroadcastMessage +
 * BroadcastRecipientDelivery), contact messages are one-to-one
 * (ContactMessage). */
async function listMyBroadcastDeliveries(userId) {
  const deliveries = await prisma.broadcastRecipientDelivery.findMany({
    where: { recipientUserId: userId },
    include: { broadcast: true },
    orderBy: { broadcast: { sentAt: "desc" } },
    take: 50,
  });

  return deliveries.map((d) => ({
    id: d.id,
    broadcastId: d.broadcastId,
    recipientGroupLabel: d.broadcast.recipientGroupLabel,
    body: d.broadcast.messageBody,
    channel: d.channel,
    status: d.status,
    deliveredAt: d.deliveredAt,
    sentAt: d.broadcast.sentAt,
  }));
}

async function sendContactMessage(input, senderUser, req, campusScope) {
  const recipient = await prisma.user.findUnique({ where: { id: input.recipientUserId } });
  if (!recipient) throw AppError.badRequest("Recipient account not found.");

  // Campus scope: a campus-scoped sender must not DM users on other
  // campuses (internal notifications pass no campusScope — their
  // recipients are already scope-validated or resolved server-side).
  // A recipient with NO campus (cross-campus staff account) is always
  // reachable — that's the "Contact School Office" path for campuses
  // whose super admin works across all campuses.
  if (campusScope && recipient.campusId && recipient.campusId !== campusScope) {
    throw AppError.forbidden("You can only message accounts on your own campus.");
  }

  const message = await prisma.contactMessage.create({
    data: {
      senderUserId: senderUser.id,
      recipientUserId: input.recipientUserId,
      aboutStudentId: input.aboutStudentId ?? null,
      aboutTeacherId: input.aboutTeacherId ?? null,
      channel: input.channel,
      body: input.body,
      status: "DELIVERED",
    },
  });

  await writeAuditLog({ actorUserId: senderUser.id, action: "SEND_CONTACT_MESSAGE", entityType: "ContactMessage", entityId: message.id, req });
  return serializeContactMessage(message);
}

module.exports = {
  sendBroadcast,
  listBroadcasts,
  sendContactMessage,
  resolveRecipientUserIds,
  getOfficeContact,
  listMyMessages,
  listMyBroadcastDeliveries,
};
