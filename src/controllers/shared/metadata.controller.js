const asyncHandler = require('../../utils/asyncHandler');
const metadataService = require('../../services/metadata.service');
const { sendSuccess } = require('../../utils/apiResponse');

const getAcademicConfig = asyncHandler(async (req, res) => {
  const data = await metadataService.getAcademicConfig(req.user);
  return sendSuccess(res, { data });
});

const getReports = asyncHandler(async (req, res) => {
  const data = await metadataService.getReportsMetadata(req.user, req.query.scope || null);
  return sendSuccess(res, { data });
});

const getLookups = asyncHandler(async (req, res) => {
  const data = await metadataService.getLookups(req.user?.collegeId || null, req.query.types || null);
  return sendSuccess(res, { data });
});

const getDashboardWidgets = asyncHandler(async (req, res) => {
  const data = await metadataService.getDashboardWidgets(req.user, req.query.panelKey || null);
  return sendSuccess(res, { data });
});

module.exports = {
  getAcademicConfig,
  getReports,
  getLookups,
  getDashboardWidgets,
};
