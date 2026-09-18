export type RoleId =
  | "super_admin"
  | "teacher"
  | "student"
  | "parent"
  | "accountant"
  | string;

export interface Role {
  shortCode: string;
  departmentId?: string | null;
  reportsToRoleId?: string | null;
  isCrossCampus?: boolean;
  permissionsVersion: number;
  id: RoleId;
  name: string;
  description: string;
  builtIn: boolean;
  userCount: number;
  permissions: RolePermission[];
}

export interface RolePermission {
  supportedActions?: ("view" | "create" | "edit" | "delete")[];
  dependencies?: Partial<Record<"view" | "create" | "edit" | "delete", { moduleKey: string; action: "view" | "create" | "edit" | "delete" }>>;
  module: string;
  label: string;
  description: string;
  /** Null/undefined for a top-level module row; set to that module's key
   * for a nested sub-feature row (e.g. "students.classSections" has
   * parentModuleKey "students"). */
  parentModuleKey?: string | null;
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  locked?: boolean;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  roleName: string;
  avatarInitials: string;
  // Null means "All Campuses" — only possible for an isCrossCampus role.
  campusId: string | null;
  isCrossCampus: boolean;
  mustChangePassword: boolean;
}

export interface Campus {
  id: string;
  name: string;
  location: string;
  activeStudents: number;
  rooms: number;
  shift: string;
  facilities: string[];
  status: "Active" | "Archived";
  campusCode?: string;
  contactNumber?: string;
  currentLocation?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  initialCapacity?: number;
  principalId?: string;
}

export interface ClassSection {
  id: string;
  grade: string;
  gradeId: string;
  section: string;
  subjectFocus?: string;
  teacherName: string;
  teacherId: string;
  room?: string;
  capacity?: number;
  studentsEnrolled: number;
  code: string;
  campusId: string;
  status: "Active" | "Archived";
  /** Manual campus-wide ordering (drag-and-drop on the Classes page) —
   * every class list and picker site-wide follows this sequence. */
  displayOrder: number;
}

export interface Student {
  id: string;
  displayId: string;
  rollNo: string;
  name: string;
  gender: "Male" | "Female";
  dob: string;
  enrollmentDate: string;
  classId: string;
  className: string;
  guardianName: string;
  contact: string;
  email: string;
  studentContact?: string;
  studentEmail?: string;
  roleId?: RoleId;
  campusId?: string;
  feeStatus: "Paid" | "Pending" | "Overdue";
  feeAmount?: number;
  /** A manually configured fee structure for this specific student,
   * overriding their grade's default. Used when a student does not pay
   * full tuition or is not enrolled in every part of the school. */
  customFeeStructure?: FeeHead[];
  attendanceRate: number;
  photoSeed: string;
  /** Lifecycle state — Active by default; Graduated (annual promotion of
   * the top grade), Transferred (left the school), or Archived (manually
   * deactivated) students are excluded from ordinary rosters unless the
   * Students Directory's Status filter specifically asks for them. */
  status: "Active" | "Transferred" | "Graduated" | "Archived";
}

export interface Teacher {
  id: string;
  employeeId: string;
  name: string;
  gender?: "Male" | "Female";
  department: string;
  joiningDate: string;
  contact: string;
  email: string;
  roleId?: RoleId;
  campusId?: string;
  status: "Active" | "On Leave";
  salaryStatus: "Paid" | "Pending";
  salaryAmount: number;
  attendanceRate: number;
  subjects: string[];
  photoSeed: string;
  /** The teacher's own login account id, if one has been provisioned — used to address them directly (e.g. Contact Teacher). */
  userId?: string;
}

export interface GradeSubject {
  id: string;
  name: string;
  icon: string;
}

export interface FeeHead {
  id: string;
  label: string;
  amount: number;
}

export interface GradeSubjectFeeConfig {
  id: string;
  /** Which campus owns this grade — grades (class names, subjects, fees)
   * are campus-scoped, so the same class name exists independently per
   * campus. */
  campusId: string;
  grade: string;
  /** Campus-unique class code ("G9"), shown as a badge on class cards —
   * also what new grades' auto-derived codes must avoid colliding with. */
  shortCode: string;
  displayOrder: number;
  subjects: GradeSubject[];
  feeStructure: FeeHead[];
}

/** One soft-deleted grade as listed by Settings → Trash — the ordinary
 * grade config plus when it was trashed and how many ACTIVE sections
 * still point at it (a warning before irreversible delete). */
export interface TrashedGrade extends GradeSubjectFeeConfig {
  deletedAt: string;
  activeSectionCount: number;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  headTeacherId?: string | null;
  headName: string;
  headPhotoSeed: string;
  staffCount: number;
  description: string;
}

export interface Holiday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  description?: string;
}

export interface FeeTransaction {
  id: string;
  displayId: string;
  studentId: string;
  studentName: string;
  amount: number;
  date: string;
  method: string;
  status: "Success" | "Pending" | "Failed";
  items: { label: string; amount: number }[];
}

export interface AttendanceDayMark {
  day: number;
  status: "present" | "absent" | "none";
}

export interface ActivityLogEntry {
  id: string;
  title: string;
  detail: string;
  time: string;
  status: "Success" | "Processed" | "Failed";
  icon: string;
  /** Where clicking this entry should navigate to. */
  href?: string;
  /** id appended as a ?highlight= param so the destination page can spotlight the row. */
  highlightId?: string;
}

export interface BroadcastMessage {
  id: string;
  recipientGroup: string;
  channel: "SMS" | "WhatsApp" | "In App";
  status: "Delivered" | "Pending" | "Failed";
  timestamp: string;
}

export interface PeriodSlot {
  label: string;
  start: string;
  end: string;
  isBreak?: boolean;
  /** Title Case weekday ("Monday") when this period belongs to a
   * per-day schedule; undefined/null when it applies to every working
   * day (the default, "same schedule every day" mode). */
  dayOfWeek?: string | null;
}

export interface TimetableEntry {
  classLabel: string;
  classSectionId: string;
  periodIndex: number;
  periodSlotDefId: string;
  versionId: string;
  dayOfWeek: string;
  slotId?: string;
  subject: string;
  subjectId?: string;
  teacher: string;
  teacherId?: string;
  unassigned?: boolean;
}

/** One recurring weekly class period, tied to a real class section and
 * teacher, used to derive both a student's "which teacher, which period"
 * view and a teacher's "which period, which class" view. */
export interface WeeklyTimetableSlot {
  day: string;
  periodLabel: string;
  start: string;
  end: string;
  classId: string;
  className: string;
  subject: string;
  teacherId: string;
  teacherName: string;
}

export interface MonthlyFeeRecord {
  month: string;
  amount: number;
  status: "Paid" | "Pending" | "Overdue";
  paidOn?: string;
  method?: string;
  /** How much of this month's invoice is already settled (partial
   * payments are legal) — remaining = amount - paidAmount. */
  paidAmount: number;
}

export interface SalaryPaymentEntry {
  id: string;
  amount: number;
  method: string;
  /** Display-formatted date the payment was recorded on. */
  paidAt: string;
  /** Name of the admin/staff user who recorded this payment, when known. */
  recordedBy?: string | null;
}

export interface MonthlySalaryRecord {
  id: string;
  month: string;
  periodYear: number;
  periodMonth: number;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  status: "Paid" | "Partially Paid" | "Pending";
  paidOn?: string;
  paidDay?: string;
  paidTime?: string;
  /** Every individual payment applied to this month — a month can be
   * settled in one go or across several partial payments, and the profile
   * ledger's history should show each one. */
  payments: SalaryPaymentEntry[];
}
