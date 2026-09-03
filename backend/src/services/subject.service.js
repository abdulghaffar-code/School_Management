const { prisma } = require("../config/prisma");

function serializeSubject(subject) {
  return { id: subject.id, name: subject.name, icon: subject.icon };
}

async function listSubjects() {
  const subjects = await prisma.subject.findMany({ orderBy: { name: "asc" } });
  return subjects.map(serializeSubject);
}

/** Reuses an existing subject by name if present (PROJECT_RULES.md §8: do
 * not create duplicate subject records when an existing one can be reused). */
async function createSubject({ name, icon }) {
  const existing = await prisma.subject.findUnique({ where: { name } });
  if (existing) return serializeSubject(existing);
  const created = await prisma.subject.create({ data: { name, icon } });
  return serializeSubject(created);
}

module.exports = { listSubjects, createSubject, serializeSubject };
