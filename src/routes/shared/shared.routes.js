const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const commRepo = require('../../repositories/communication.repository');
const { authenticate } = require('../../middleware/auth.middleware');
const { enforceCollegeIsolation } = require('../../middleware/tenant.middleware');
const { sendSuccess } = require('../../utils/apiResponse');

const router = express.Router();
router.use(authenticate, enforceCollegeIsolation);

// Global search scoped strictly to req.tenant.collegeId
router.get('/search', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return sendSuccess(res, { data: { students: [], staff: [], enquiries: [] } });

  if (req.tenant.isSuperAdmin) {
    const collegesRes = await executeQuery(
      `SELECT TOP 10 CollegeId, CollegeCode, Name, City, Status FROM dbo.Colleges
       WHERE IsDeleted = 0 AND (Name LIKE N'%' + @Q + N'%' OR CollegeCode LIKE N'%' + @Q + N'%')`,
      [{ name: 'Q', type: sql.NVarChar(100), value: q }]
    );
    return sendSuccess(res, { data: { colleges: collegesRes.recordset } });
  }

  const collegeId = req.tenant.collegeId;
  const [studentsRes, staffRes, enquiriesRes] = await Promise.all([
    executeQuery(
      `SELECT TOP 10 StudentId, AdmissionNo, RollNo, StudentName, MobileNumber
       FROM dbo.Students
       WHERE CollegeId = @CollegeId AND IsDeleted = 0
         AND (StudentName LIKE N'%' + @Q + N'%' OR MobileNumber LIKE N'%' + @Q + N'%' OR AdmissionNo LIKE N'%' + @Q + N'%' OR RollNo LIKE N'%' + @Q + N'%')`,
      [{ name: 'CollegeId', type: sql.Int, value: collegeId }, { name: 'Q', type: sql.NVarChar(100), value: q }]
    ),
    executeQuery(
      `SELECT TOP 10 StaffId, StaffCode, FullName, Designation, Phone
       FROM dbo.Staff
       WHERE CollegeId = @CollegeId AND IsDeleted = 0
         AND (FullName LIKE N'%' + @Q + N'%' OR StaffCode LIKE N'%' + @Q + N'%' OR Phone LIKE N'%' + @Q + N'%')`,
      [{ name: 'CollegeId', type: sql.Int, value: collegeId }, { name: 'Q', type: sql.NVarChar(100), value: q }]
    ),
    executeQuery(
      `SELECT TOP 10 EnquiryId, EnquiryNo, StudentName, MobileNumber, Status
       FROM dbo.Enquiries
       WHERE CollegeId = @CollegeId AND IsDeleted = 0
         AND (StudentName LIKE N'%' + @Q + N'%' OR MobileNumber LIKE N'%' + @Q + N'%' OR EnquiryNo LIKE N'%' + @Q + N'%')`,
      [{ name: 'CollegeId', type: sql.Int, value: collegeId }, { name: 'Q', type: sql.NVarChar(100), value: q }]
    ),
  ]);

  return sendSuccess(res, {
    data: {
      students: studentsRes.recordset,
      staff: staffRes.recordset,
      enquiries: enquiriesRes.recordset,
    },
  });
}));

router.get('/notifications', asyncHandler(async (req, res) => {
  const rows = await commRepo.listUserNotifications(req.tenant.collegeId, req.user.userId);
  return sendSuccess(res, { data: rows });
}));

router.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  await commRepo.markNotificationRead(req.user.userId, parseInt(req.params.id, 10));
  return sendSuccess(res, { message: 'Notification marked as read' });
}));

module.exports = router;
