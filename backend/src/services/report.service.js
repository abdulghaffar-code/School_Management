const { prisma } = require("../config/prisma");

/** Revenue vs. expenses vs. salary payouts, month by month, for the
 * financial reports page. All three sides read real ledger tables. */
async function getFinancialSummary(campusScope, monthsBack = 6) {
  const campusWhere = campusScope ? { campusId: campusScope } : {};
  const now = new Date();
  const rows = [];

  for (let i = monthsBack - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

    const [revenueAgg, expenseAgg, salaryAgg] = await Promise.all([
      prisma.feeTransaction.aggregate({ where: { ...campusWhere, status: "SUCCESS", paidAt: { gte: start, lt: end } }, _sum: { amount: true } }),
      prisma.expense.aggregate({ where: { ...campusWhere, expenseDate: { gte: start, lt: end } }, _sum: { amount: true } }),
      prisma.salaryPayment.aggregate({ where: { paidAt: { gte: start, lt: end }, ...(campusScope ? { salaryRecord: { campusId: campusScope } } : {}) }, _sum: { amount: true } }),
    ]);

    const revenue = Number(revenueAgg._sum.amount ?? 0);
    const expenses = Number(expenseAgg._sum.amount ?? 0);
    const salaries = Number(salaryAgg._sum.amount ?? 0);

    rows.push({
      month: start.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
      revenue,
      expenses,
      salaries,
      net: revenue - expenses - salaries,
    });
  }
  return rows;
}

/** Student vs. teacher attendance rate, month by month. */
async function getAttendanceSummaryReport(campusScope, monthsBack = 6) {
  const now = new Date();
  const rows = [];

  for (let i = monthsBack - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

    const studentWhere = { date: { gte: start, lt: end }, ...(campusScope ? { student: { campusId: campusScope } } : {}) };
    const teacherWhere = { date: { gte: start, lt: end }, ...(campusScope ? { teacher: { campusId: campusScope } } : {}) };

    const [studentTotal, studentPresent, teacherTotal, teacherPresent] = await Promise.all([
      prisma.studentAttendance.count({ where: studentWhere }),
      prisma.studentAttendance.count({ where: { ...studentWhere, status: "PRESENT" } }),
      prisma.teacherAttendance.count({ where: teacherWhere }),
      prisma.teacherAttendance.count({ where: { ...teacherWhere, status: "PRESENT" } }),
    ]);

    rows.push({
      month: start.toLocaleDateString("en-US", { month: "short", year: "numeric" }),
      studentAttendanceRate: studentTotal > 0 ? Math.round((studentPresent / studentTotal) * 100) : null,
      teacherAttendanceRate: teacherTotal > 0 ? Math.round((teacherPresent / teacherTotal) * 100) : null,
    });
  }
  return rows;
}

module.exports = { getFinancialSummary, getAttendanceSummaryReport };
