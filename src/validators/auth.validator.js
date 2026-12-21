const { z } = require('zod');
const { LOGIN_TYPES } = require('../config/constants');

const loginSchema = z.object({
  collegeCode: z.string().trim().max(30).optional().nullable(),
  username: z.string().trim().min(2, 'Username is required').max(100),
  password: z.string().min(4, 'Password is required').max(128),
  loginType: z.enum(Object.keys(LOGIN_TYPES)).optional().nullable(),
});

const refreshSchema = z.object({
  refreshToken: z.string().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

module.exports = {
  loginSchema,
  refreshSchema,
  changePasswordSchema,
};
