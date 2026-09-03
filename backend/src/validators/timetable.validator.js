const { z } = require("zod");

const DAY_ENUM = z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);

const updateWorkingDaysSchema = z.object({
  workingDays: z.array(DAY_ENUM).min(1, "At least one working day is required."),
});

const periodSlotDefSchema = z.object({
  label: z.string().trim().min(1),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format."),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM format."),
  isBreak: z.boolean().default(false),
  // Omitted/undefined = this period applies to every working day (the
  // default, "same schedule all week" mode). Set = this period belongs to
  // that one day only ("different schedule per day" mode) — a whole
  // `periods` array must be consistently all-set or all-omitted, checked
  // below, since mixing the two within one schedule version is meaningless.
  dayOfWeek: DAY_ENUM.optional(),
});

/** Rejects a `periods` array that mixes day-scoped and all-days entries —
 * either every period names a specific day (per-day mode) or none do
 * (uniform mode); a version can't be "half and half". */
function assertConsistentDayScoping(periods, ctx) {
  if (!periods || periods.length === 0) return;
  const scopedCount = periods.filter((p) => p.dayOfWeek).length;
  if (scopedCount > 0 && scopedCount < periods.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["periods"],
      message: "Every period must either specify a day (per-day schedule) or none must (same schedule every day) — not a mix of both.",
    });
  }
}

const createPeriodScheduleVersionSchema = z
  .object({
    effectiveYear: z.coerce.number().int().min(2000).max(2100),
    effectiveMonth: z.coerce.number().int().min(1).max(12),
    label: z.string().trim().optional(),
    periods: z.array(periodSlotDefSchema).min(1, "At least one period is required."),
  })
  .superRefine((data, ctx) => assertConsistentDayScoping(data.periods, ctx));

const updatePeriodScheduleVersionSchema = z
  .object({
    label: z.string().trim().optional(),
    periods: z.array(periodSlotDefSchema).optional(),
  })
  .superRefine((data, ctx) => assertConsistentDayScoping(data.periods, ctx));

const assignSlotSchema = z.object({
  versionId: z.string().trim().min(1),
  periodSlotDefId: z.string().trim().min(1),
  dayOfWeek: DAY_ENUM,
  classSectionId: z.string().trim().min(1),
  subjectId: z.string().trim().min(1),
  teacherId: z.string().trim().min(1),
});

module.exports = {
  updateWorkingDaysSchema,
  createPeriodScheduleVersionSchema,
  updatePeriodScheduleVersionSchema,
  assignSlotSchema,
};
