const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const ATTENDANCE_SQL = require('../sql/attendance.sql');
const { createNotification } = require('../services/notificationDispatcher.service');
const { assertIdsInCollege } = require('../utils/tenantGuard.util');

async function markBulkStudentAttendance(collegeId, { sessionId, batchId, classId, sectionId, subjectId, attendanceDate, records }, actorUserId) {
  await withTransaction(async (txReq) => {
    await assertIdsInCollege(collegeId, 'Students', records.map((r) => r.studentId), txReq);
    if (classId) await assertIdsInCollege(collegeId, 'Classes', [classId], txReq);
    if (batchId) await assertIdsInCollege(collegeId, 'Batches', [batchId], txReq);
    for (const r of records) {
      await executeQuery(
        ATTENDANCE_SQL.UPSERT_STUDENT_ATTENDANCE,
        [
          { name: 'CollegeId', type: sql.Int, value: collegeId },
          { name: 'SessionId', type: sql.Int, value: sessionId || null },
          { name: 'BatchId', type: sql.Int, value: batchId || null },
          { name: 'ClassId', type: sql.Int, value: classId || null },
          { name: 'SectionId', type: sql.Int, value: sectionId || null },
          { name: 'SubjectId', type: sql.Int, value: subjectId || null },
          { name: 'StudentId', type: sql.Int, value: r.studentId },
          { name: 'AttendanceDate', type: sql.Date, value: attendanceDate },
          { name: 'Status', type: sql.NVarChar(15), value: r.status },
          { name: 'Remarks', type: sql.NVarChar(300), value: r.remarks || null },
          { name: 'MarkedByUserId', type: sql.Int, value: actorUserId },
        ],
        txReq
      );
    }
  });
}

async function markStaffAttendance(collegeId, { attendanceDate, records }, actorUserId) {
  await withTransaction(async (txReq) => {
    await assertIdsInCollege(collegeId, 'Staff', records.map((r) => r.staffId), txReq);
    for (const r of records) {
      await executeQuery(
        ATTENDANCE_SQL.UPSERT_STAFF_ATTENDANCE,
        [
          { name: 'CollegeId', type: sql.Int, value: collegeId },
          { name: 'StaffId', type: sql.Int, value: r.staffId },
          { name: 'AttendanceDate', type: sql.Date, value: attendanceDate },
          { name: 'Status', type: sql.NVarChar(15), value: r.status },
          { name: 'Remarks', type: sql.NVarChar(300), value: r.remarks || null },
          { name: 'MarkedByUserId', type: sql.Int, value: actorUserId },
        ],
        txReq
      );
    }
  });
}

async function listAttendance(collegeId, filters) {
  const res = await executeQuery(ATTENDANCE_SQL.LIST_ATTENDANCE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'AttendanceType', type: sql.NVarChar(15), value: filters.attendanceType || null },
    { name: 'ClassId', type: sql.Int, value: filters.classId || null },
    { name: 'SectionId', type: sql.Int, value: filters.sectionId || null },
    { name: 'SubjectId', type: sql.Int, value: filters.subjectId || null },
    { name: 'StudentId', type: sql.Int, value: filters.studentId || null },
    { name: 'StaffId', type: sql.Int, value: filters.staffId || null },
    { name: 'FromDate', type: sql.Date, value: filters.fromDate || null },
    { name: 'ToDate', type: sql.Date, value: filters.toDate || null },
    { name: 'Offset', type: sql.Int, value: filters.offset || 0 },
    { name: 'Limit', type: sql.Int, value: filters.limit || 20 },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function getStudentSummary(collegeId, { classId = null, studentId = null, fromDate = null, toDate = null } = {}) {
  const res = await executeQuery(ATTENDANCE_SQL.STUDENT_ATTENDANCE_SUMMARY, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'FromDate', type: sql.Date, value: fromDate },
    { name: 'ToDate', type: sql.Date, value: toDate },
  ]);
  return res.recordset;
}

async function sendLowAttendanceAlerts(collegeId, threshold = 75) {
  const summary = await getStudentSummary(collegeId);
  const lowStudents = summary.filter((s) => s.TotalClasses > 0 && Number(s.AttendancePercentage) < threshold);
  for (const s of lowStudents) {
    await createNotification({
      collegeId,
      userId: s.UserId,
      channel: 'IN_APP',
      title: 'Low Attendance Alert',
      message: `Your attendance is ${s.AttendancePercentage}%, below the required ${threshold}%.`,
      relatedEntityType: 'Students',
      relatedEntityId: s.StudentId,
      emailTemplateCode: s.Email ? 'ATTENDANCE_ALERT' : null,
      recipientEmail: s.Email || null,
      emailData: {
        studentName: s.StudentName,
        rollNo: s.RollNo,
        percentage: s.AttendancePercentage,
        presentCount: s.PresentCount,
        totalClasses: s.TotalClasses,
        threshold,
      },
    });
  }
  return lowStudents;
}

async function createCorrectionRequest(collegeId, data, userId) {
  const res = await executeQuery(ATTENDANCE_SQL.CREATE_CORRECTION_REQUEST, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'AttendanceId', type: sql.BigInt, value: data.attendanceId },
    { name: 'RequestedStatus', type: sql.NVarChar(15), value: data.requestedStatus },
    { name: 'Reason', type: sql.NVarChar(400), value: data.reason },
    { name: 'RequestedByUserId', type: sql.Int, value: userId },
  ]);
  return res.recordset[0];
}

async function listCorrections(collegeId) {
  const res = await executeQuery(ATTENDANCE_SQL.LIST_CORRECTIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset;
}

async function decideCorrection(collegeId, correctionId, decision, actorUserId) {
  return withTransaction(async (txReq) => {
    const res = await executeQuery(
      ATTENDANCE_SQL.DECIDE_CORRECTION,
      [
        { name: 'CorrectionId', type: sql.Int, value: correctionId },
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'ApprovalStatus', type: sql.NVarChar(20), value: decision },
        { name: 'ReviewedByUserId', type: sql.Int, value: actorUserId },
      ],
      txReq
    );
    const updated = res.recordset[0];
    if (!updated) return null;

    if (decision === 'APPROVED') {
      await executeQuery(
        `UPDATE dbo.Attendance SET Status = @Status, UpdatedAt = SYSUTCDATETIME()
         WHERE AttendanceId = @AttendanceId AND CollegeId = @CollegeId;`,
        [
          { name: 'Status', type: sql.NVarChar(15), value: updated.RequestedStatus },
          { name: 'AttendanceId', type: sql.BigInt, value: updated.AttendanceId },
          { name: 'CollegeId', type: sql.Int, value: collegeId },
        ],
        txReq
      );
    }
    return updated;
  });
}

module.exports = {
  markBulkStudentAttendance,
  markStaffAttendance,
  listAttendance,
  getStudentSummary,
  sendLowAttendanceAlerts,
  createCorrectionRequest,
  listCorrections,
  decideCorrection,
};
