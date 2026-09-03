const { prisma } = require("../config/prisma");
const { resolveCampusFilter } = require("../utils/campusFilter");

/**
 * Alerts are deliberately *derived* from real operational data rather than
 * a stored Notification table — an overdue invoice or a failed delivery is
 * already a fact recorded elsewhere; a separate table would just be a
 * second, driftable copy of the same information (PROJECT_RULES.md §9:
 * don't store what can be correctly derived).
 */
async function getAlerts(campusScope, limit = 20, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const campusWhere = effectiveCampusId ? { campusId: effectiveCampusId } : {};

  const [overdueInvoices, failedDeliveries] = await Promise.all([
    prisma.feeInvoice.findMany({
      where: { status: "OVERDUE", ...campusWhere },
      include: { student: true },
      orderBy: { dueDate: "asc" },
      take: limit,
    }),
    prisma.broadcastRecipientDelivery.findMany({
      where: { status: "FAILED", ...(effectiveCampusId ? { broadcast: { campusId: effectiveCampusId } } : {}) },
      include: { broadcast: true },
      orderBy: { id: "desc" },
      take: limit,
    }),
  ]);

  const alerts = [
    ...overdueInvoices.map((inv) => ({
      id: `fee-overdue-${inv.id}`,
      type: "FEE_OVERDUE",
      severity: "high",
      title: "Fee Payment Overdue",
      detail: `${inv.student.name} has an unpaid invoice of $${Number(inv.totalAmount).toLocaleString()} due ${inv.dueDate.toDateString()}.`,
      relatedStudentId: inv.studentId,
      createdAt: inv.dueDate,
    })),
    ...failedDeliveries.map((delivery) => ({
      id: `delivery-failed-${delivery.id}`,
      type: "MESSAGE_FAILED",
      severity: "medium",
      title: "Message Delivery Failed",
      detail: `A ${delivery.channel} message to "${delivery.broadcast.recipientGroupLabel}" failed to deliver.`,
      relatedBroadcastId: delivery.broadcastId,
      createdAt: delivery.broadcast.sentAt,
    })),
  ];

  alerts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return alerts.slice(0, limit);
}

module.exports = { getAlerts };
