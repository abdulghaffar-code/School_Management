const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const permissionRowSchema = z.object({
  moduleKey: z.string().min(1),
  view: z.boolean().default(false),
  create: z.boolean().default(false),
  edit: z.boolean().default(false),
  delete: z.boolean().default(false),
});

const createRoleSchema = z.object({
  name: z.string().trim().min(1, "Role name is required."),
  shortCode: z.string().trim().min(1, "Short code is required.").regex(/^[a-z0-9_]+$/, "Short code may only contain lowercase letters, numbers, and underscores."),
  description: z.string().trim().min(1, "Description is required."),
  departmentId: z.string().trim().min(1).optional(),
  reportsToRoleId: z.string().trim().min(1).optional(),
  permissions: z.array(permissionRowSchema).min(1, "At least one module permission row is required."),
});

const updateRoleSchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  name: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  reportsToRoleId: z.string().trim().min(1).nullable().optional(),
  permissions: z.array(permissionRowSchema).optional(),
});

const listRolesQuerySchema = paginationQuerySchema.extend({});

const batchRolePermissionsSchema = z.object({ roles: z.array(z.object({ roleId: z.string().min(1), expectedVersion: z.number().int().positive(), permissions: z.array(permissionRowSchema) })).min(1).max(100) });
module.exports = { createRoleSchema, updateRoleSchema, listRolesQuerySchema, batchRolePermissionsSchema };
