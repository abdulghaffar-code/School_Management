const { z } = require("zod");

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/** Merge into any list-endpoint query schema via `.extend(paginationQuerySchema.shape)`. */
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  sortBy: z.string().min(1).optional(),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().trim().min(1).optional(),
});

/** Turns validated pagination query params into Prisma skip/take. */
function toPrismaPage({ page, pageSize }) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

/** Builds the `meta` object for a paginated response envelope. */
function buildMeta({ page, pageSize }, total) {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

module.exports = { paginationQuerySchema, toPrismaPage, buildMeta, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE };
