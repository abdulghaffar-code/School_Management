const { z } = require("zod");
const { paginationQuerySchema } = require("../utils/pagination");

const createCampusSchema = z.object({
  name: z.string().trim().min(1, "Campus name is required."),
  location: z.string().trim().min(1, "Location is required."),
  address: z.string().trim().min(1, "Physical address is required."),
  city: z.string().trim().min(1, "City is required."),
  postalCode: z.string().trim().min(1).optional(),
  contactNumber: z.string().trim().min(1, "Official contact number is required."),
  currentLocation: z.string().trim().optional(),
  shift: z.string().trim().min(1, "Please select or add an operating shift."),
  rooms: z.coerce.number().int().min(0).default(0),
  initialCapacity: z.coerce.number().int().positive().optional(),
  facilities: z.array(z.string().trim().min(1)).default([]),
  principalId: z.string().trim().min(1).optional(),
});

const updateCampusSchema = createCampusSchema.partial();

const listCampusesQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

module.exports = { createCampusSchema, updateCampusSchema, listCampusesQuerySchema };
