const { z } = require('zod');

const createCollegeSchema = z.object({
  collegeCode: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(200),
  shortName: z.string().trim().max(50).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(30).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  city: z.string().trim().max(100).optional().nullable(),
  state: z.string().trim().max(100).optional().nullable(),
  country: z.string().trim().max(100).optional().default('India'),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
  adminUsername: z.string().trim().min(3).max(100).optional(),
  adminFullName: z.string().trim().min(2).max(150).optional(),
  adminEmail: z.string().email().optional().or(z.literal('')),
  adminPhone: z.string().trim().max(30).optional(),
  adminPassword: z.string().min(8).optional(),
});

const updateCollegeSchema = createCollegeSchema.omit({ collegeCode: true, adminUsername: true, adminFullName: true, adminEmail: true, adminPhone: true, adminPassword: true });

const createCollegeAdminSchema = z.object({
  username: z.string().trim().min(3).max(100),
  fullName: z.string().trim().min(2).max(150),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(30).optional().nullable(),
  password: z.string().min(8).optional(),
});

const updateModulesSchema = z.object({
  modules: z.array(z.object({
    moduleCode: z.string().min(2),
    isEnabled: z.boolean(),
    config: z.record(z.any()).optional().nullable(),
  })).min(1),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).optional(),
});

module.exports = {
  createCollegeSchema,
  updateCollegeSchema,
  createCollegeAdminSchema,
  updateModulesSchema,
  resetPasswordSchema,
};
