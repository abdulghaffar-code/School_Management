const { prisma } = require("../config/prisma");
const feeService = require("./fee.service");
const expenseService = require("./expense.service");
const attendanceService = require("./attendance.service");
const activityService = require("./activity.service");
const alertsService = require("./alerts.service");
const { resolveCampusFilter } = require("../utils/campusFilter");

/**
 * Single aggregate endpoint backing the dashboard's summary cards, trend
 * chart, and side panels — everything here reads real, already-persisted
 * ledgers/logs (no fabricated numbers), matching what each metric's own
 * dedicated endpoint would return, just bundled into one round trip.
 */
async function getOverview(campusScope, queryCampusId) {
  const effectiveCampusId = resolveCampusFilter(campusScope, queryCampusId);
  const campusWhere = effectiveCampusId ? { campusId: effectiveCampusId } : {};
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    studentCount,
    teacherCount,
    activeClassSectionCount,
    campusCount,
    feeOverview,
    revenueTrend,
    totalExpensesThisMonth,
    attendanceOverview,
    salaryPaidCount,
    salaryPendingCount,
    recentActivity,
    alerts,
  ] = await Promise.all([
    prisma.student.count({ where: { status: "ACTIVE", ...campusWhere } }),
    prisma.teacher.count({ where: { status: "ACTIVE", ...campusWhere } }),
    prisma.classSection.count({ where: campusWhere }),
    // Deliberately keyed on the raw campusScope, not effectiveCampusId — a
    // cross-campus role viewing one campus via the active-campus filter
    // still manages every campus, so "Total Campuses" should stay the true
    // count; only a genuinely campus-locked role (real campusScope) has
    // exactly one campus in their whole world.
    campusScope ? Promise.resolve(1) : prisma.campus.count({ where: { status: "ACTIVE" } }),
    feeService.getFeeOverview(campusScope, queryCampusId),
    feeService.getCollectionTrend(campusScope, 6, queryCampusId),
    expenseService.getTotalExpenses(effectiveCampusId, { from: startOfMonth }),
    attendanceService.getAttendanceOverview(campusScope, queryCampusId),
    // Archived teachers' stale monthly records count as neither paid nor
    // pending — the payroll overview doesn't list them either.
    prisma.teacherSalaryRecord.count({ where: { status: "PAID", periodYear: now.getFullYear(), periodMonth: now.getMonth() + 1, teacher: { status: { not: "ARCHIVED" } }, ...campusWhere } }),
    prisma.teacherSalaryRecord.count({ where: { status: "PENDING", periodYear: now.getFullYear(), periodMonth: now.getMonth() + 1, teacher: { status: { not: "ARCHIVED" } }, ...campusWhere } }),
    activityService.listActivity({ page: 1, pageSize: 8, campusId: queryCampusId }, campusScope),
    alertsService.getAlerts(campusScope, 5, queryCampusId),
  ]);

  return {
    counts: { students: studentCount, teachers: teacherCount, classSections: activeClassSectionCount, campuses: campusCount },
    fee: feeOverview,
    revenueTrend,
    expensesThisMonth: totalExpensesThisMonth,
    attendance: attendanceOverview,
    salary: { paidThisMonth: salaryPaidCount, pendingThisMonth: salaryPendingCount },
    recentActivity: recentActivity.data,
    alerts,
  };
}

module.exports = { getOverview };
