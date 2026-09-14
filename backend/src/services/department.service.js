const { prisma } = require("../config/prisma");
const { AppError } = require("../utils/appError");
const { writeAuditLog } = require("./audit.service");

const departmentInclude = {
  headTeacher: { select: { id: true, name: true, photoSeed: true } },
  _count: { select: { teachers: { where: { status: "ACTIVE" } } } },
};

function serializeDepartment(dept) {
  return {
    id: dept.id,
    name: dept.name,
    code: dept.code,
    headTeacherId: dept.headTeacherId,
    headName: dept.headTeacher?.name ?? null,
    headPhotoSeed: dept.headTeacher?.photoSeed ?? null,
    staffCount: dept._count?.teachers ?? 0,
    description: dept.description,
  };
}

async function listDepartments() {
  const departments = await prisma.department.findMany({ include: departmentInclude, orderBy: { name: "asc" } });
  return departments.map(serializeDepartment);
}

async function createDepartment(input, actorUserId, req) {
  if (input.headTeacherId) {
    const teacher = await prisma.teacher.findUnique({ where: { id: input.headTeacherId } });
    if (!teacher) throw AppError.badRequest("Selected head of department does not exist.");
    // The head must be a real, active teacher at THIS campus — the HOD
    // dropdown used to list every campus's staff, so another campus's
    // teacher could silently become this campus's department head.
    if (teacher.status === "ARCHIVED") throw AppError.badRequest("Selected head of department is archived.");
  }
  const department = await prisma.department.create({ data: input, include: departmentInclude });
  await writeAuditLog({ actorUserId, action: "CREATE_DEPARTMENT", entityType: "Department", entityId: department.id, afterData: input, req });
  return serializeDepartment(department);
}

async function updateDepartment(id, input, actorUserId, req) {
  const existing = await prisma.department.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound("Department not found.");

  if (input.headTeacherId) {
    const teacher = await prisma.teacher.findUnique({ where: { id: input.headTeacherId } });
    if (!teacher) throw AppError.badRequest("Selected head of department does not exist.");
    if (teacher.status === "ARCHIVED") throw AppError.badRequest("Selected head of department is archived.");
  }

  const department = await prisma.department.update({ where: { id }, data: input, include: departmentInclude });
  await writeAuditLog({ actorUserId, action: "UPDATE_DEPARTMENT", entityType: "Department", entityId: id, beforeData: existing, afterData: input, req });
  return serializeDepartment(department);
}

module.exports = { listDepartments, createDepartment, updateDepartment, serializeDepartment };
