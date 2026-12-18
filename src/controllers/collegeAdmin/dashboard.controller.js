const asyncHandler = require('../../utils/asyncHandler');
const dashboardRepo = require('../../repositories/dashboard.repository');
const { sendSuccess } = require('../../utils/apiResponse');

const getDashboard = asyncHandler(async (req, res) => {
  const data = await dashboardRepo.getCollegeDashboard(req.tenant.collegeId);
  return sendSuccess(res, { data });
});

module.exports = { getDashboard };
