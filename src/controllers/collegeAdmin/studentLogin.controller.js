const asyncHandler = require('../../utils/asyncHandler');
const studentLoginService = require('../../services/studentLogin.service');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendPaginated } = require('../../utils/apiResponse');

const listStudentLogins = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await studentLoginService.listStudentLogins(req.tenant.collegeId, req.query, { offset, limit });
  return sendPaginated(res, { rows, total, page, limit });
});

const getBatchOptions = asyncHandler(async (req, res) => {
  const batches = await studentLoginService.getBatchOptions(req.tenant.collegeId);
  return sendSuccess(res, { data: batches });
});

const previewBulkOperation = asyncHandler(async (req, res) => {
  const summary = await studentLoginService.previewBulkOperation(req.tenant.collegeId, req.body);
  return sendSuccess(res, { data: summary });
});

const bulkGenerateLogins = asyncHandler(async (req, res) => {
  const result = await studentLoginService.bulkGenerateLogins(req.tenant.collegeId, req.body, req.user);
  return sendSuccess(res, {
    data: result,
    message: `Processed ${result.totalTargeted} students: ${result.createdCount} created, ${result.skippedExistingCount} existing skipped, ${result.failedCount} failed.`,
  });
});

const bulkResetPasswords = asyncHandler(async (req, res) => {
  const result = await studentLoginService.bulkResetPasswords(req.tenant.collegeId, req.body, req.user);
  return sendSuccess(res, {
    data: result,
    message: `Password reset completed: ${result.resetCount} reset, ${result.failedCount} skipped/failed.`,
  });
});

const recordExportAudit = asyncHandler(async (req, res) => {
  await studentLoginService.recordCredentialExportAudit(req.tenant.collegeId, req.body || {}, req.user);
  return sendSuccess(res, { message: 'Credential export audit logged' });
});

const exportCredentialsExcel = asyncHandler(async (req, res) => {
  const buffer = await studentLoginService.exportCredentialsExcel(req.tenant.collegeId, req.body || {}, req.user);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="student-credentials-report.xlsx"');
  return res.send(buffer);
});

module.exports = {
  listStudentLogins,
  getBatchOptions,
  previewBulkOperation,
  bulkGenerateLogins,
  bulkResetPasswords,
  recordExportAudit,
  exportCredentialsExcel,
};
