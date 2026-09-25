require("dotenv").config();
const bcrypt = require("bcrypt");
const { PERMISSION_MODULES } = require("../src/constants/permissionModules");
const { PERMISSION_SUB_FEATURES } = require("../src/constants/permissionSubFeatures");
// Reuse the app's singleton client (Prisma 7 requires an explicit driver
// adapter now — see src/config/prisma.js) rather than constructing a
// bare, adapter-less PrismaClient here.
const { prisma } = require("../src/config/prisma");

const SALT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS || 12);

function hash(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

// One test login per role, all overridable via .env — every credential
// this script creates comes from here rather than being scattered as
// string literals, so `.env` is the single place to look up (or change)
// what logs into a freshly seeded database.
const SEED_CREDENTIALS = {
  superAdmin: { email: process.env.SEED_SUPER_ADMIN_EMAIL, password: process.env.SEED_SUPER_ADMIN_PASSWORD },
  teacher: { password: process.env.SEED_TEACHER_PASSWORD || "Ewe#Teach2026!" },
  accountant: {
    email: process.env.SEED_ACCOUNTANT_EMAIL || "michael.chang@eweschool.edu",
    password: process.env.SEED_ACCOUNTANT_PASSWORD || "Ewe#Acct2026!",
  },
  student: {
    email: process.env.SEED_STUDENT_EMAIL || "student.demo@ewe.edu",
    password: process.env.SEED_STUDENT_PASSWORD || "Ewe#Student2026!",
  },
  parent: {
    email: process.env.SEED_PARENT_EMAIL || "parent.demo@ewe.edu",
    password: process.env.SEED_PARENT_PASSWORD || "Ewe#Parent2026!",
  },
};

// ---------------------------------------------------------------------------
// Reference data — equivalent in spirit to frontend/src/lib/data.ts's mock
// arrays (same shape, same scale), not a byte-identical replica: real IDs,
// real generated codes, and real relations replace the frontend's
// client-fabricated ones.
// ---------------------------------------------------------------------------

const ROLE_DEFS = [
  {
    shortCode: "super_admin",
    name: "Super Admin",
    description: "Full administrative access across every campus and module.",
    builtIn: true,
    isCrossCampus: true,
    permissions: [], // isCrossCampus roles are granted everything (see permission.service.js)
  },
  {
    shortCode: "teacher",
    name: "Teachers",
    description: "Classroom instruction, attendance, and student progress.",
    builtIn: true,
    permissions: [
      { moduleKey: "students", view: true, create: true, edit: true, delete: true },
      // view-only: fee COLLECTION (recording payments) is accountant-only —
      // a teacher reads student invoices/fee status but never records a
      // payment. fee.collectPayment (sub-feature) mirrors fee:create, so
      // flipping create to false also removes the Collect Fee button path.
      { moduleKey: "fee", view: true, create: false, edit: false, delete: false },
      { moduleKey: "attendance", view: true, create: true, edit: true, delete: true },
      { moduleKey: "messaging", view: true, create: true, edit: false, delete: false },
      // view-only — a teacher reads their own weekly schedule (My Classes,
      // My Weekly Schedule) but assigning slots is a Settings, Academic
      // Schedules admin action, not a teacher self-service one.
      { moduleKey: "timetable", view: true, create: false, edit: false, delete: false },
      { moduleKey: "settings", view: true, create: false, edit: false, delete: false },
    ],
  },
  {
    shortCode: "accountant",
    name: "Accountant",
    description: "Fee collection, salary disbursement, and financial reports.",
    builtIn: true,
    permissions: [
      { moduleKey: "students", view: true, create: false, edit: false, delete: false },
      { moduleKey: "fee", view: true, create: true, edit: true, delete: true },
      // Payroll is separate from "fee" specifically so a teacher with
      // fee visibility (student invoices) never inherits access to every
      // colleague's salary — only accountant and super_admin get it.
      { moduleKey: "payroll", view: true, create: true, edit: true, delete: false },
      { moduleKey: "attendance", view: true, create: false, edit: false, delete: false },
      // Accountant has a dedicated "Fee Reminders and Messages" page that
      // both sends broadcasts (fee reminders to parents) and reviews the
      // send history — needs both view and create, not neither.
      { moduleKey: "messaging", view: true, create: true, edit: false, delete: false },
      // Needed for the accountant's dedicated Financial Reports page
      // (GET /reports/financial-summary, /reports/attendance-summary).
      { moduleKey: "reports", view: true, create: false, edit: false, delete: false },
      { moduleKey: "settings", view: false, create: false, edit: false, delete: false },
    ],
  },
  {
    shortCode: "student",
    name: "Student",
    description: "Self service access to fees, attendance, and schedule.",
    builtIn: true,
    permissions: [
      { moduleKey: "students", view: true, create: false, edit: false, delete: false },
      { moduleKey: "fee", view: true, create: false, edit: false, delete: false },
      { moduleKey: "attendance", view: true, create: false, edit: false, delete: false },
      // create:true so the "Contact School Office" box on a student's own
      // Messages page can actually send (POST /messaging/contact).
      { moduleKey: "messaging", view: true, create: true, edit: false, delete: false },
      // view-only — needed for the student's own "My Weekly Schedule" page.
      { moduleKey: "timetable", view: true, create: false, edit: false, delete: false },
      { moduleKey: "settings", view: false, create: false, edit: false, delete: false },
    ],
  },
  {
    shortCode: "parent",
    name: "Parents",
    description: "Visibility into their children's academic and fee records.",
    builtIn: true,
    permissions: [
      { moduleKey: "students", view: true, create: false, edit: false, delete: false },
      { moduleKey: "fee", view: true, create: false, edit: false, delete: false },
      { moduleKey: "attendance", view: true, create: false, edit: false, delete: false },
      // Same reasoning as student — needed to contact the school office.
      { moduleKey: "messaging", view: true, create: true, edit: false, delete: false },
      // view-only — same visibility-into-my-child's-records pattern as fee
      // and attendance above.
      { moduleKey: "timetable", view: true, create: false, edit: false, delete: false },
      { moduleKey: "settings", view: false, create: false, edit: false, delete: false },
    ],
  },
];

const DEPARTMENT_DEFS = [
  { code: "MATH", name: "Mathematics", description: "Covers algebra, calculus, and statistics across all grade levels." },
  { code: "SCI", name: "Science", description: "Physics, chemistry, and biology laboratories and coursework." },
  { code: "HUM", name: "Humanities", description: "English literature, history, and social studies." },
];

const CAMPUS_DEFS = [
  {
    name: "Main Campus, City Branch",
    location: "Downtown Sector 4",
    address: "123 Education Blvd, Downtown Sector 4",
    city: "Karachi",
    postalCode: "74700",
    contactNumber: "03001234567",
    shift: "Morning and Evening Shifts",
    rooms: 24,
    initialCapacity: 1500,
    facilities: ["Computer Lab", "Library", "Sports Ground"],
  },
  {
    name: "North Campus",
    location: "Education Hub East",
    address: "88 Innovation Way, Education Hub East",
    city: "Karachi",
    postalCode: "74800",
    contactNumber: "03007654321",
    shift: "Morning Shift Only",
    rooms: 12,
    initialCapacity: 1000,
    facilities: ["Language Lab", "Study Hall"],
  },
  {
    name: "Coaching Center",
    location: "West Park Avenue",
    address: "10 West Park Avenue",
    city: "Karachi",
    postalCode: "74900",
    contactNumber: "03009876543",
    shift: "Evening Shift Only",
    rooms: 8,
    initialCapacity: 500,
    facilities: ["Test Prep Lab"],
  },
];

const TEACHER_DEFS = [
  { name: "Arthur Jenkins", gender: "MALE", dept: "SCI", salary: 4200 },
  { name: "Robert Jenkins", gender: "MALE", dept: "MATH", salary: 3800 },
  { name: "Emily Chen", gender: "FEMALE", dept: "SCI", salary: 4100 },
  { name: "Sarah Davis", gender: "FEMALE", dept: "HUM", salary: 3600 },
  { name: "David Smith", gender: "MALE", dept: "MATH", salary: 4400 },
  { name: "Marcus Reed", gender: "MALE", dept: "MATH", salary: 3200 },
  { name: "Elena Lopez", gender: "FEMALE", dept: "SCI", salary: 3500, status: "ON_LEAVE" },
  { name: "David Palmer", gender: "MALE", dept: "HUM", salary: 3700, status: "ON_LEAVE" },
];

const GRADE_DEFS = [
  {
    name: "Grade 9",
    shortCode: "G9",
    subjects: [
      { name: "Mathematics", icon: "calculator" },
      { name: "Physics", icon: "atom" },
      { name: "Chemistry", icon: "flask" },
      { name: "English Literature", icon: "globe" },
    ],
    feeHeads: [
      { label: "Tuition Fee", amount: 800 },
      { label: "Library Fee", amount: 150 },
      { label: "Laboratory Fee", amount: 200 },
      { label: "Sports Fee", amount: 50 },
    ],
  },
  {
    name: "Grade 10",
    shortCode: "G10",
    subjects: [
      { name: "Mathematics", icon: "calculator" },
      { name: "Physics", icon: "atom" },
      { name: "Chemistry", icon: "flask" },
      { name: "Biology", icon: "flask" },
      { name: "English Literature", icon: "globe" },
      { name: "Computer Science", icon: "bar-chart" },
    ],
    feeHeads: [
      { label: "Tuition Fee", amount: 900 },
      { label: "Library Fee", amount: 150 },
      { label: "Laboratory Fee", amount: 250 },
      { label: "Sports Fee", amount: 50 },
    ],
  },
  {
    name: "Grade 11",
    shortCode: "G11",
    subjects: [
      { name: "Advanced Mathematics", icon: "calculator" },
      { name: "Literature and Arts", icon: "book" },
      { name: "World History", icon: "globe" },
    ],
    feeHeads: [
      { label: "Tuition Fee", amount: 1000 },
      { label: "Library Fee", amount: 150 },
      { label: "Laboratory Fee", amount: 250 },
      { label: "Sports Fee", amount: 100 },
    ],
  },
  {
    name: "Grade 12",
    shortCode: "G12",
    subjects: [
      { name: "Calculus", icon: "calculator" },
      { name: "Physics", icon: "atom" },
      { name: "Chemistry", icon: "flask" },
      { name: "English Literature", icon: "globe" },
    ],
    feeHeads: [
      { label: "Tuition Fee", amount: 1100 },
      { label: "Library Fee", amount: 150 },
      { label: "Laboratory Fee", amount: 300 },
      { label: "Sports Fee", amount: 100 },
    ],
  },
];

// One class section per grade, all under the main campus, matching the
// scale of the frontend mock (4 sections total).
const CLASS_SECTION_DEFS = [
  { gradeShortCode: "G9", section: "A", room: "101", homeroomTeacher: "Robert Jenkins" },
  { gradeShortCode: "G10", section: "B", room: "102", homeroomTeacher: "Emily Chen" },
  { gradeShortCode: "G11", section: "C", room: "205", homeroomTeacher: "Sarah Davis" },
  { gradeShortCode: "G12", section: "A", room: "302", homeroomTeacher: "David Smith" },
];

const STUDENT_FIRST_NAMES_M = ["Michael", "Marcus", "Aiden", "Ethan", "Noah", "Liam", "James"];
const STUDENT_FIRST_NAMES_F = ["Sarah", "Elena", "Sophia", "Isabella", "Olivia", "Ava", "Mia"];
const STUDENT_LAST_NAMES = ["Wong", "Rodriguez", "Johnson", "Chen", "Williams", "Garcia", "Miller", "Davis", "Brown", "Wilson", "Moore", "Taylor", "Anderson", "Thomas"];
const GUARDIAN_FIRST_NAMES = ["Robert", "David", "James", "Michael", "William", "Richard", "Thomas", "Charles", "Daniel", "Matthew", "Andrew", "Kevin", "Brian", "Steven"];

function feeStatusForIndex(i) {
  if (i % 5 === 4) return "OVERDUE";
  if (i % 3 === 1) return "PENDING";
  return "PAID";
}

async function upsertPermissionModules() {
  for (const mod of PERMISSION_MODULES) {
    await prisma.permissionModule.upsert({ where: { key: mod.key }, create: mod, update: mod });
  }
  console.log(`✓ ${PERMISSION_MODULES.length} permission modules`);
}

async function upsertRoles() {
  const roleByShortCode = {};
  for (const def of ROLE_DEFS) {
    const role = await prisma.role.upsert({
      where: { shortCode: def.shortCode },
      create: { name: def.name, shortCode: def.shortCode, description: def.description, builtIn: def.builtIn, isCrossCampus: !!def.isCrossCampus },
      update: { name: def.name, description: def.description },
    });
    for (const perm of def.permissions) {
      await prisma.rolePermission.upsert({
        where: { roleId_moduleKey: { roleId: role.id, moduleKey: perm.moduleKey } },
        // `locked: false` is included deliberately: deployments seeded by
        // older versions stamped some rows locked (e.g. "settings" for
        // non-admin roles). Re-seeding now clears those stale flags so the
        // permissions stay editable on the roles page.
        create: { roleId: role.id, ...perm, locked: false },
        update: { ...perm, locked: false },
      });
    }
    roleByShortCode[def.shortCode] = role;
  }
  console.log(`✓ ${ROLE_DEFS.length} roles`);
  return roleByShortCode;
}

/**
 * The nested sub-feature layer under each top-level module (see
 * PERMISSION_SUB_FEATURES). Must run after upsertRoles() — it derives every
 * role's sub-feature booleans by copying whatever already-seeded
 * {module, action} value actually enforces that sub-feature's real route
 * today (see each entry's `fields`), so a role's effective behavior is
 * unchanged the moment this ships: a sub-feature starts exactly as
 * permissive as the flag that already gates it.
 */
async function upsertPermissionSubFeatures(roleByShortCode) {
  for (const feature of PERMISSION_SUB_FEATURES) {
    await prisma.permissionModule.upsert({
      where: { key: feature.key },
      create: { key: feature.key, label: feature.label, description: feature.description, parentModuleKey: feature.parentModuleKey },
      update: { label: feature.label, description: feature.description, parentModuleKey: feature.parentModuleKey },
    });
  }

  for (const def of ROLE_DEFS) {
    // isCrossCampus roles (Super Admin) are granted every module —
    // sub-features included — via the isCrossCampus bypass in
    // permission.service.js; they never get explicit RolePermission rows,
    // same convention as their empty top-level `permissions: []`.
    if (def.isCrossCampus) continue;

    const role = roleByShortCode[def.shortCode];
    const existingByModule = new Map(def.permissions.map((p) => [p.moduleKey, p]));

    for (const feature of PERMISSION_SUB_FEATURES) {
      const data = { view: false, create: false, edit: false, delete: false };
      for (const [action, source] of Object.entries(feature.fields)) {
        const sourceRow = existingByModule.get(source.from);
        data[action] = !!(sourceRow && sourceRow[source.action]);
      }
      await prisma.rolePermission.upsert({
        where: { roleId_moduleKey: { roleId: role.id, moduleKey: feature.key } },
        // Same as upsertRoles(): explicitly clear stale `locked` flags left
        // by older seed versions.
        create: { roleId: role.id, moduleKey: feature.key, ...data, locked: false },
        update: { ...data, locked: false },
      });
    }
  }
  console.log(`✓ ${PERMISSION_SUB_FEATURES.length} permission sub-features`);
}

async function upsertDepartments() {
  const byCode = {};
  for (const def of DEPARTMENT_DEFS) {
    const dept = await prisma.department.upsert({
      where: { code: def.code },
      create: def,
      update: { name: def.name, description: def.description },
    });
    byCode[def.code] = dept;
  }
  console.log(`✓ ${DEPARTMENT_DEFS.length} departments`);
  return byCode;
}

async function upsertCampuses() {
  const campuses = [];
  for (const def of CAMPUS_DEFS) {
    let campus = await prisma.campus.findFirst({ where: { name: def.name } });
    if (!campus) {
      campus = await prisma.$transaction(async (tx) => {
        const created = await tx.campus.create({ data: { ...def, campusCode: `PENDING-${Date.now()}-${Math.random()}` } });
        const { generateCampusCode } = require("../src/services/idGenerator.service");
        const campusCode = generateCampusCode(created.sequenceNumber, new Date());
        return tx.campus.update({ where: { id: created.id }, data: { campusCode } });
      });
    }
    campuses.push(campus);
  }
  console.log(`✓ ${campuses.length} campuses`);
  return campuses;
}

async function upsertTeachers(departmentByCode, mainCampus) {
  const { generateTeacherEmployeeId } = require("../src/services/idGenerator.service");
  const teachers = [];
  for (const def of TEACHER_DEFS) {
    let teacher = await prisma.teacher.findFirst({ where: { name: def.name } });
    if (!teacher) {
      teacher = await prisma.$transaction(async (tx) => {
        const employeeId = await generateTeacherEmployeeId(tx, {
          campusId: mainCampus.id,
          campusSequenceNumber: mainCampus.sequenceNumber,
          gender: def.gender,
          date: new Date(),
        });
        const email = `${def.name.toLowerCase().replace(/\s+/g, ".")}@eweschool.edu`;
        const user = await tx.user.create({
          data: {
            email,
            passwordHash: await hash(SEED_CREDENTIALS.teacher.password),
            roleId: (await tx.role.findUnique({ where: { shortCode: "teacher" } })).id,
            campusId: mainCampus.id,
            mustChangePassword: true,
          },
        });
        return tx.teacher.create({
          data: {
            employeeId,
            name: def.name,
            gender: def.gender,
            departmentId: departmentByCode[def.dept].id,
            campusId: mainCampus.id,
            joiningDate: new Date(2015, 0, 1),
            teacherContact: "+1 (555) 000 0000",
            teacherEmail: email,
            userId: user.id,
            photoSeed: def.name,
            status: def.status || "ACTIVE",
            salaryStatus: "PAID",
            salaryAmount: def.salary,
          },
        });
      });
    }
    teachers.push(teacher);
  }
  console.log(`✓ ${teachers.length} teachers (seed login password: ${SEED_CREDENTIALS.teacher.password})`);
  return teachers;
}

async function upsertGrades(mainCampus) {
  // Grades are campus-scoped (each campus owns its own class list,
  // subjects, and fees), so the seed creates the demo grade set under the
  // main campus only — other campuses deliberately start from an empty
  // slate, exactly like the user's requirement "har cheez apni hogi,
  // initial se add karni hogi".
  const gradesByShortCode = {};
  for (const def of GRADE_DEFS) {
    let grade = await prisma.grade.findUnique({
      where: { campusId_shortCode: { campusId: mainCampus.id, shortCode: def.shortCode } },
    });
    if (!grade) {
      grade = await prisma.grade.create({
        data: { campusId: mainCampus.id, name: def.name, shortCode: def.shortCode },
      });
      for (const [index, s] of def.subjects.entries()) {
        let subject = await prisma.subject.findUnique({ where: { name: s.name } });
        if (!subject) subject = await prisma.subject.create({ data: { name: s.name, icon: s.icon } });
        await prisma.gradeSubject.create({ data: { gradeId: grade.id, subjectId: subject.id, sortOrder: index } });
      }
      for (const [index, f] of def.feeHeads.entries()) {
        await prisma.gradeFeeHead.create({ data: { gradeId: grade.id, label: f.label, amount: f.amount, sortOrder: index } });
      }
    }
    gradesByShortCode[def.shortCode] = grade;
  }
  console.log(`✓ ${GRADE_DEFS.length} grades (campus-scoped, under ${mainCampus.name}) with subjects and fee structures`);
  return gradesByShortCode;
}

async function upsertClassSections(gradesByShortCode, mainCampus, teachers) {
  const sections = [];
  for (const def of CLASS_SECTION_DEFS) {
    const grade = gradesByShortCode[def.gradeShortCode];
    let section = await prisma.classSection.findUnique({
      where: { gradeId_campusId_section: { gradeId: grade.id, campusId: mainCampus.id, section: def.section } },
    });
    if (!section) {
      const teacher = teachers.find((t) => t.name === def.homeroomTeacher);
      section = await prisma.classSection.create({
        data: {
          gradeId: grade.id,
          campusId: mainCampus.id,
          section: def.section,
          room: def.room,
          teacherId: teacher ? teacher.id : null,
          code: grade.shortCode,
        },
      });
    }
    sections.push(section);
  }
  console.log(`✓ ${sections.length} class sections`);
  return sections;
}

// The one student (and, by extension, one parent) given a real login —
// everyone else stays a records-only Student/Guardian row exactly like a
// real school where most students/guardians never activate a portal
// account. index 1 lands on "Elena Rodriguez", matching the old frontend
// mock's demo student for continuity.
const DEMO_LOGIN_STUDENT_INDEX = 1;

async function upsertStudents(sections, mainCampus, studentRole, parentRole) {
  const { generateStudentDisplayId } = require("../src/services/idGenerator.service");
  const total = 14;
  let created = 0;

  for (let i = 0; i < total; i++) {
    const gender = i % 2 === 0 ? "MALE" : "FEMALE";
    const firstName = gender === "MALE" ? STUDENT_FIRST_NAMES_M[i % STUDENT_FIRST_NAMES_M.length] : STUDENT_FIRST_NAMES_F[i % STUDENT_FIRST_NAMES_F.length];
    const lastName = STUDENT_LAST_NAMES[i % STUDENT_LAST_NAMES.length];
    const name = `${firstName} ${lastName}`;

    const existing = await prisma.student.findFirst({ where: { name } });
    if (existing) continue;

    const section = sections[i % sections.length];
    const guardianName = `${GUARDIAN_FIRST_NAMES[i % GUARDIAN_FIRST_NAMES.length]} ${lastName}`;

    await prisma.$transaction(async (tx) => {
      const displayId = await generateStudentDisplayId(tx, {
        campusId: mainCampus.id,
        campusSequenceNumber: mainCampus.sequenceNumber,
        gender,
        date: new Date(),
      });

      const guardian = await tx.guardian.create({
        data: { name: guardianName, phone: `+1 (555) ${100 + i} ${2000 + i * 7}`, email: null },
      });

      const rollNoCount = await tx.student.count({ where: { classSectionId: section.id } });

      await tx.student.create({
        data: {
          displayId,
          rollNo: `${section.code}${section.section} ${String(rollNoCount + 1).padStart(2, "0")}`,
          name,
          gender,
          dob: new Date(2008 + (i % 4), 2, 15),
          enrollmentDate: new Date(2023, 8, 1),
          classSectionId: section.id,
          guardianId: guardian.id,
          campusId: mainCampus.id,
          photoSeed: name,
          feeStatus: feeStatusForIndex(i),
        },
      });
    });
    created += 1;
  }
  console.log(`✓ ${created} students created (${total - created} already existed)`);
}

/** Grants one specific student (and their guardian) a real portal login —
 * separate from the create-loop above, and re-checked on every seed run,
 * so it also backfills a login onto a student/guardian row that was
 * created by an older version of this script before demo logins existed. */
async function ensureDemoStudentAndParentLogin(mainCampus, studentRole, parentRole) {
  // DEMO_LOGIN_STUDENT_INDEX (1) is odd, i.e. FEMALE per the loop's
  // `i % 2 === 0 ? MALE : FEMALE` — kept in sync with upsertStudents above.
  const firstName = STUDENT_FIRST_NAMES_F[DEMO_LOGIN_STUDENT_INDEX % STUDENT_FIRST_NAMES_F.length];
  const lastName = STUDENT_LAST_NAMES[DEMO_LOGIN_STUDENT_INDEX % STUDENT_LAST_NAMES.length];
  const name = `${firstName} ${lastName}`;

  const student = await prisma.student.findFirst({ where: { name }, include: { guardian: true } });
  if (!student) return;

  if (!student.guardian.userId) {
    const guardianUser = await prisma.user.create({
      data: {
        email: SEED_CREDENTIALS.parent.email,
        passwordHash: await hash(SEED_CREDENTIALS.parent.password),
        roleId: parentRole.id,
        campusId: mainCampus.id,
        mustChangePassword: true,
      },
    });
    await prisma.guardian.update({ where: { id: student.guardianId }, data: { userId: guardianUser.id, email: SEED_CREDENTIALS.parent.email } });
  }

  if (!student.userId) {
    const studentUser = await prisma.user.create({
      data: {
        email: SEED_CREDENTIALS.student.email,
        passwordHash: await hash(SEED_CREDENTIALS.student.password),
        roleId: studentRole.id,
        campusId: mainCampus.id,
        mustChangePassword: true,
      },
    });
    await prisma.student.update({ where: { id: student.id }, data: { userId: studentUser.id } });
  }

  console.log(
    `✓ Demo student/parent logins: ${SEED_CREDENTIALS.student.email} / ${SEED_CREDENTIALS.student.password}, ${SEED_CREDENTIALS.parent.email} / ${SEED_CREDENTIALS.parent.password}`,
  );
}

async function upsertAccountant(roleByShortCode, mainCampus) {
  const { email, password } = SEED_CREDENTIALS.accountant;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log("✓ Accountant demo account already exists");
    return;
  }
  await prisma.user.create({
    data: {
      email,
      passwordHash: await hash(password),
      roleId: roleByShortCode.accountant.id,
      campusId: mainCampus.id,
      mustChangePassword: true,
    },
  });
  console.log(`✓ Accountant demo account created (${email} / ${password})`);
}

async function upsertSuperAdmin(roleByShortCode, mainCampus) {
  const { email, password } = SEED_CREDENTIALS.superAdmin;
  if (!email || !password) {
    console.warn("⚠ SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD not set — skipping super-admin bootstrap account.");
    return;
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log("✓ Super-admin account already exists");
    return;
  }
  await prisma.user.create({
    data: {
      email,
      passwordHash: await hash(password),
      roleId: roleByShortCode.super_admin.id,
      campusId: mainCampus.id,
      mustChangePassword: false,
    },
  });
  console.log(`✓ Super-admin bootstrap account created (${email})`);
}

async function main() {
  console.log("Seeding EWE School Management System database...\n");

  await upsertPermissionModules();
  const roleByShortCode = await upsertRoles();
  await upsertPermissionSubFeatures(roleByShortCode);
  const departmentByCode = await upsertDepartments();
  const campuses = await upsertCampuses();
  const mainCampus = campuses[0];

  await prisma.schoolSettings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  console.log("✓ School settings (default 5-day working week)");

  const teachers = await upsertTeachers(departmentByCode, mainCampus);
  const gradesByShortCode = await upsertGrades(mainCampus);
  const sections = await upsertClassSections(gradesByShortCode, mainCampus, teachers);
  await upsertStudents(sections, mainCampus, roleByShortCode.student, roleByShortCode.parent);
  await ensureDemoStudentAndParentLogin(mainCampus, roleByShortCode.student, roleByShortCode.parent);
  await upsertAccountant(roleByShortCode, mainCampus);
  await upsertSuperAdmin(roleByShortCode, mainCampus);

  console.log("\nSeed complete.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
