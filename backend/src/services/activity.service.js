const { prisma } = require("../config/prisma");
const { toPrismaPage, buildMeta } = require("../utils/pagination");
const { resolveCampusFilter } = require("../utils/campusFilter");

/**
 * Writes one row to the user-facing, navigable dashboard feed (distinct
 * from AuditLog, which is the non-navigable compliance trail — see
 * audit.service.js). Exactly one of the `related*` fields should be set
 * per call; the rest are left null by default.
 */
async function logActivity({
  title,
  detail,
  status = "SUCCESS",
  icon,
  actorUserId,
  campusId,
  relatedStudentId,
  relatedTeacherId,
  relatedClassSectionId,
  relatedTransactionId,
  relatedBroadcastId,
}) {
  await prisma.activityLogEntry.create({
    data: {
      title,
      detail,
      status,
      icon,
      actorUserId: actorUserId ?? null,
      campusId: campusId ?? null,
      relatedStudentId: relatedStudentId ?? null,
      relatedTeacherId: relatedTeacherId ?? null,
      relatedClassSectionId: relatedClassSectionId ?? null,
      relatedTransactionId: relatedTransactionId ?? null,
      relatedBroadcastId: relatedBroadcastId ?? null,
    },
  });
}

function serializeActivity(entry) {
  return {
    id: entry.id,
    title: entry.title,
    detail: entry.detail,
    status: entry.status,
    icon: entry.icon,
    actorUserId: entry.actorUserId,
    campusId: entry.campusId,
    relatedStudentId: entry.relatedStudentId,
    relatedTeacherId: entry.relatedTeacherId,
    relatedClassSectionId: entry.relatedClassSectionId,
    relatedTransactionId: entry.relatedTransactionId,
    relatedBroadcastId: entry.relatedBroadcastId,
    createdAt: entry.createdAt,
  };
}

/** Paginated, most-recent-first feed for the dashboard "Recent Activity" panel. */
async function listActivity(query, campusScope) {
  const effectiveCampusId = resolveCampusFilter(campusScope, query.campusId);
  const where = { ...(effectiveCampusId ? { campusId: effectiveCampusId } : {}) };
  const [rows, total] = await Promise.all([
    prisma.activityLogEntry.findMany({ where, orderBy: { createdAt: "desc" }, ...toPrismaPage(query) }),
    prisma.activityLogEntry.count({ where }),
  ]);
  return { data: rows.map(serializeActivity), meta: buildMeta(query, total) };
}

module.exports = { logActivity, listActivity, serializeActivity };
