const { prisma } = require("../config/prisma");

/**
 * Writes a compliance audit-trail row. Called explicitly from services
 * after any mutation PROJECT_RULES.md §22 covers (auth events, permission
 * changes, financial operations, record updates, admin actions) — not a
 * generic middleware, because the before/after payload is business-specific
 * to each mutation.
 *
 * Never pass password hashes, tokens, or OTP values in beforeData/afterData.
 */
async function writeAuditLog({ actorUserId, action, entityType, entityId, beforeData, afterData, req }) {
  await prisma.auditLog.create({
    data: {
      actorUserId: actorUserId ?? null,
      action,
      entityType,
      entityId: entityId ?? null,
      beforeData: beforeData ?? undefined,
      afterData: afterData ?? undefined,
      ipAddress: req?.ip ?? null,
      userAgent: req?.get?.("user-agent") ?? null,
    },
  });
}

/**
 * Reads back the audit trail for one entity, optionally narrowed to
 * specific actions (e.g. only "UPDATE_TEACHER" rows). Index-backed via
 * @@index([entityType, entityId]) on AuditLog. Generic on purpose — any
 * "who changed this, and to what" feature can reuse it rather than each
 * needing its own history table.
 */
async function getEntityAuditTrail(entityType, entityId, actions) {
  return prisma.auditLog.findMany({
    where: { entityType, entityId, ...(actions ? { action: { in: actions } } : {}) },
    orderBy: { createdAt: "desc" },
  });
}

module.exports = { writeAuditLog, getEntityAuditTrail };
