const asyncHandler = require('../utils/asyncHandler');
const authService = require('../services/auth.service');
const { sendSuccess } = require('../utils/apiResponse');

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const getLoginTypes = asyncHandler(async (_req, res) => {
  const data = await authService.getLoginTypes();
  return sendSuccess(res, { data });
});

const getPublicConfig = asyncHandler(async (_req, res) => {
  const data = await authService.getPublicConfig();
  return sendSuccess(res, { data });
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login({
    collegeCode: req.body.collegeCode,
    username: req.body.username,
    password: req.body.password,
    loginType: req.body.loginType,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });

  res.cookie('erp_refresh_token', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, {
    message: 'Login successful',
    data: result,
  });
});

const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.erp_refresh_token || req.body?.refreshToken;
  const result = await authService.refreshSession(token);
  res.cookie('erp_refresh_token', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  return sendSuccess(res, {
    message: 'Session refreshed',
    data: result,
  });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.user?.sessionId);
  res.clearCookie('erp_refresh_token');
  return sendSuccess(res, { message: 'Logged out successfully' });
});

const me = asyncHandler(async (req, res) => {
  const profile = await authService.getProfile(req.user.userId);
  return sendSuccess(res, { data: profile });
});

const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword({
    userId: req.user.userId,
    collegeId: req.user.collegeId,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  return sendSuccess(res, { message: 'Password updated successfully' });
});

module.exports = {
  getLoginTypes,
  getPublicConfig,
  login,
  refresh,
  logout,
  me,
  changePassword,
};
