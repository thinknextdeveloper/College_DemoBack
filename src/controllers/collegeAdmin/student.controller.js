const asyncHandler = require('../../utils/asyncHandler');
const studentRepo = require('../../repositories/student.repository');
const customFieldRepo = require('../../repositories/customField.repository');
const { generateNextNumber } = require('../../services/numbering.service');
const { withTransaction } = require('../../database/transaction');
const { parsePagination } = require('../../utils/pagination.util');
const { sendSuccess, sendCreated, sendPaginated } = require('../../utils/apiResponse');
const { NotFoundError, BadRequestError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const listStudents = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { rows, total } = await studentRepo.listStudents(req.tenant.collegeId, {
    courseId: req.query.courseId ? parseInt(req.query.courseId, 10) : null,
    departmentId: req.query.departmentId ? parseInt(req.query.departmentId, 10) : null,
    classId: req.query.classId ? parseInt(req.query.classId, 10) : null,
    semesterId: req.query.semesterId ? parseInt(req.query.semesterId, 10) : null,
    sectionId: req.query.sectionId ? parseInt(req.query.sectionId, 10) : null,
    sessionId: req.query.sessionId ? parseInt(req.query.sessionId, 10) : null,
    batchId: req.query.batchId ? parseInt(req.query.batchId, 10) : null,
    admissionBatch: req.query.admissionBatch || null,
    status: req.query.status || null,
    loginStatus: req.query.loginStatus || null,
    search: req.query.search || null,
    showDeleted: req.query.showDeleted === 'true',
    offset,
    limit,
  });
  return sendPaginated(res, { rows, total, page, limit });
});

const createStudent = asyncHandler(async (req, res) => {
  if (!req.body?.studentName || !req.body?.mobileNumber || !req.body?.courseId || !req.body?.sessionId) {
    throw new BadRequestError('studentName, mobileNumber, courseId, and sessionId are required');
  }
  const collegeId = req.tenant.collegeId;
  const created = await withTransaction(async (txReq) => {
    const admissionNo = req.body.admissionNo?.trim() || (await generateNextNumber(collegeId, 'STUDENT_ADM', {}, txReq));
    return studentRepo.createStudent(
      collegeId,
      {
        ...req.body,
        admissionNo,
      },
      txReq
    );
  });
  return sendCreated(res, created, 'Student profile created');
});

const getStudent = asyncHandler(async (req, res) => {
  const studentId = parseInt(req.params.id, 10);
  const student = await studentRepo.findById(req.tenant.collegeId, studentId);
  if (!student) throw new NotFoundError('Student not found');
  const [documents, customFields] = await Promise.all([
    studentRepo.listDocuments(req.tenant.collegeId, studentId),
    customFieldRepo.getEntityValues(req.tenant.collegeId, MODULE_CODES.STUDENT, 'STUDENT', studentId),
  ]);
  return sendSuccess(res, { data: { ...student, documents, customFields } });
});

const updateStudent = asyncHandler(async (req, res) => {
  const studentId = parseInt(req.params.id, 10);
  const updated = await studentRepo.updateStudent(req.tenant.collegeId, studentId, req.body);
  if (!updated) throw new NotFoundError('Student not found');
  if (req.body.customFields) {
    await customFieldRepo.saveEntityValues(req.tenant.collegeId, 'STUDENT', studentId, req.body.customFields);
  }
  return sendSuccess(res, { data: updated, message: 'Student profile updated' });
});

const promoteOrTransfer = asyncHandler(async (req, res) => {
  const studentId = parseInt(req.params.id, 10);
  const result = await studentRepo.promoteOrTransfer(req.tenant.collegeId, studentId, req.body, req.user.userId);
  if (!result) throw new NotFoundError('Student not found');
  return sendSuccess(res, { data: result, message: 'Student status/promotion processed' });
});

const deleteStudent = asyncHandler(async (req, res) => {
  const ok = await studentRepo.softDelete(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!ok) throw new NotFoundError('Student not found');
  return sendSuccess(res, { message: 'Student soft-deleted' });
});

const restoreStudent = asyncHandler(async (req, res) => {
  const restored = await studentRepo.restoreStudent(req.tenant.collegeId, parseInt(req.params.id, 10));
  if (!restored) throw new NotFoundError('Deleted student not found');
  return sendSuccess(res, { data: restored, message: 'Student restored successfully' });
});

const addDocument = asyncHandler(async (req, res) => {
  const doc = await studentRepo.addDocument(
    req.tenant.collegeId,
    parseInt(req.params.id, 10),
    req.body.fileId,
    req.body.documentType,
    req.body.remarks
  );
  return sendCreated(res, doc, 'Document linked to student');
});

module.exports = {
  listStudents,
  createStudent,
  getStudent,
  updateStudent,
  promoteOrTransfer,
  deleteStudent,
  restoreStudent,
  addDocument,
};
