const asyncHandler = require('../../utils/asyncHandler');
const sharedService = require('../../services/shared.service');
const { sendSuccess } = require('../../utils/apiResponse');

const search = asyncHandler(async (req, res) => {
  const data = await sharedService.globalSearch({
    query: req.query.q,
    isSuperAdmin: req.tenant.isSuperAdmin,
    collegeId: req.tenant.collegeId,
  });
  return sendSuccess(res, { data });
});

const listNotifications = asyncHandler(async (req, res) => {
  const rows = await sharedService.listNotifications(req.tenant.collegeId, req.user.userId);
  return sendSuccess(res, { data: rows });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  await sharedService.markNotificationAsRead(req.user.userId, parseInt(req.params.id, 10));
  return sendSuccess(res, { message: 'Notification marked as read' });
});

module.exports = {
  search,
  listNotifications,
  markNotificationRead,
};
