const { z } = require('zod');

const optionalText = (max) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max).optional().nullable()
  );

const optionalEmail = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.string().trim().email('Enter a valid email address').max(150).optional().nullable()
);

const optionalMinText = (min, max, label) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().min(min, `${label} must be at least ${min} characters`).max(max).optional()
  );

const optionalPassword = z.preprocess(
  (v) => (typeof v === 'string' && v === '' ? undefined : v),
  z.string().min(8, 'Password must be at least 8 characters').max(128).optional()
);

const collegeDetailsShape = {
  name: z.string().trim().min(2, 'College name is required').max(200),
  shortName: optionalText(50),
  email: optionalEmail,
  phone: optionalText(30),
  website: optionalText(200),
  address: optionalText(500),
  city: optionalText(100),
  state: optionalText(100),
  country: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? 'India' : v),
    z.string().trim().max(100).optional().default('India')
  ),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional().default('ACTIVE'),
};

const createCollegeSchema = z.object({
  collegeCode: z.string().trim().min(2, 'College code is required').max(30),
  ...collegeDetailsShape,
  adminUsername: optionalMinText(3, 100, 'Admin username'),
  adminFullName: optionalMinText(2, 150, 'Admin full name'),
  adminEmail: optionalEmail,
  adminPhone: optionalText(30),
  adminPassword: optionalPassword,
}).superRefine((data, ctx) => {
  const hasAnyAdminField = Boolean(
    data.adminUsername || data.adminFullName || data.adminEmail || data.adminPhone || data.adminPassword
  );
  if (hasAnyAdminField && !data.adminUsername) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['adminUsername'],
      message: 'Admin username is required when creating initial College Admin',
    });
  }
  if (hasAnyAdminField && !data.adminFullName) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['adminFullName'],
      message: 'Admin full name is required when creating initial College Admin',
    });
  }
});

const updateCollegeSchema = z.object(collegeDetailsShape);

const createCollegeAdminSchema = z.object({
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(100),
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  email: optionalEmail,
  phone: optionalText(30),
  password: optionalPassword,
  replaceUserId: z.coerce.number().int().positive().optional().nullable(),
});

const updateCollegeAdminSchema = z.object({
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(100),
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  email: optionalEmail,
  phone: optionalText(30),
});

const updateCollegeAdminStatusSchema = z.object({
  isActive: z.boolean(),
  isLocked: z.boolean().optional(),
});

const updateModulesSchema = z.object({
  modules: z.array(z.object({
    moduleCode: z.string().min(2),
    isEnabled: z.boolean(),
    config: z.record(z.any()).optional().nullable(),
  })).min(1),
});

const resetPasswordSchema = z.object({
  newPassword: optionalPassword,
});

const createGlobalUserSchema = z.object({
  collegeId: z.coerce.number().int().positive('College is required'),
  userType: z.enum(['COLLEGE_ADMIN', 'HOD', 'STAFF', 'STUDENT', 'CUSTOM']),
  roleId: z.coerce.number().int().positive().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  staffId: z.coerce.number().int().positive().optional().nullable(),
  staffCode: optionalText(40),
  designation: optionalText(100),
  studentId: z.coerce.number().int().positive().optional().nullable(),
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(100),
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  email: optionalEmail,
  phone: optionalText(30),
  password: optionalPassword,
});

const updateGlobalUserSchema = z.object({
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(100),
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  email: optionalEmail,
  phone: optionalText(30),
  roleId: z.coerce.number().int().positive().optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
});

const updateGlobalUserStatusSchema = z.object({
  action: z.enum(['ACTIVATE', 'DEACTIVATE', 'UNLOCK']).optional(),
  isActive: z.boolean().optional(),
  isLocked: z.boolean().optional(),
});

module.exports = {
  createCollegeSchema,
  updateCollegeSchema,
  createCollegeAdminSchema,
  updateCollegeAdminSchema,
  updateCollegeAdminStatusSchema,
  updateModulesSchema,
  resetPasswordSchema,
  createGlobalUserSchema,
  updateGlobalUserSchema,
  updateGlobalUserStatusSchema,
};
