const asyncHandler = require('../../utils/asyncHandler');
const staffRepo = require('../../repositories/staff.repository');
const staffService = require('../../services/staff.service');
const { parsePagination } = require('../../utils/pagination.util');
const { parseExcelBuffer } = require('../../utils/excel.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError, BadRequestError } = require('../../utils/appError');

const listStaff = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await staffRepo.listStaff(req.tenant.collegeId, {
    departmentId: req.query.departmentId ? parseInt(req.query.departmentId, 10) : null,
    status: req.query.status || null,
    search: req.query.search || null,
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const getStaff = asyncHandler(async (req, res) => {
  const staff = await staffRepo.findById(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!staff) throw new NotFoundError('Staff member not found');
  return sendSuccess(res, { data: staff });
});

const createStaff = asyncHandler(async (req, res) => {
  const result = await staffService.createStaffWithAccount(req.tenant.collegeId, req.body, req.user);
  return sendCreated(res, result, 'Staff account created successfully');
});

const updateStaff = asyncHandler(async (req, res) => {
  const updated = await staffRepo.updateStaff(req.tenant.collegeId, parseInt(req.params.id, 10), req.body);
  if (!updated) throw new NotFoundError('Staff member not found');
  return sendSuccess(res, { data: updated, message: 'Staff updated' });
});

const deleteStaff = asyncHandler(async (req, res) => {
  const ok = await staffRepo.softDelete(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Staff member not found');
  return sendSuccess(res, { message: 'Staff deleted' });
});

const resetStaffPassword = asyncHandler(async (req, res) => {
  const result = await staffService.resetStaffPassword(
    req.tenant.collegeId,
    parseInt(req.params.id, 10),
    req.body?.newPassword || null,
    req.user
  );
  return sendSuccess(res, { data: result, message: 'Staff temporary password generated successfully' });
});

const bulkImportStaff = asyncHandler(async (req, res) => {
  if (!req.file) throw new BadRequestError('Excel file is required');
  const rows = await parseExcelBuffer(req.file.buffer);
  const results = { created: 0, errors: [] };

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    if (!r.FullName) {
      results.errors.push({ row: i + 2, error: 'Missing FullName' });
      continue;
    }
    try {
      await staffService.createStaffWithAccount(req.tenant.collegeId, {
        fullName: r.FullName,
        designation: r.Designation || null,
        qualification: r.Qualification || null,
        phone: r.Phone || null,
        email: r.Email || null,
      }, req.user);
      results.created += 1;
    } catch (err) {
      results.errors.push({ row: i + 2, error: err.message });
    }
  }

  return sendSuccess(res, { data: results, message: `Imported ${results.created} staff records` });
});

module.exports = {
  listStaff,
  getStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  resetStaffPassword,
  bulkImportStaff,
};
