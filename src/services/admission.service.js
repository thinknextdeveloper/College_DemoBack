const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const admissionRepo = require('../repositories/admission.repository');
const regRepo = require('../repositories/registration.repository');
const enquiryRepo = require('../repositories/enquiry.repository');
const collegeRepo = require('../repositories/college.repository');
const customFieldRepo = require('../repositories/customField.repository');
const auditRepo = require('../repositories/audit.repository');
const { generateNextNumber } = require('./numbering.service');
const { createNotification } = require('./notificationDispatcher.service');
const { sendBrandedEmailAsync } = require('./email.service');
const { hashPassword, generateTempPassword } = require('../utils/password.util');
const { assertIdsInCollege, assertAcademicHierarchy } = require('../utils/tenantGuard.util');
const { NotFoundError, BadRequestError } = require('../utils/appError');
const { MODULE_CODES, USER_TYPES } = require('../config/constants');

async function createAdmission(collegeId, data, actorUser) {
  return withTransaction(async (txReq) => {
    let payload = { ...data };
    if (data.registrationId) {
      const reg = await regRepo.findById(collegeId, data.registrationId, txReq);
      if (!reg) throw new NotFoundError('Source registration not found');
      payload = {
        ...payload,
        studentName: payload.studentName || reg.StudentName,
        fatherOrGuardianName: payload.fatherOrGuardianName || reg.FatherOrGuardianName,
        mobileNumber: payload.mobileNumber || reg.MobileNumber,
        email: payload.email || reg.Email,
        gender: payload.gender || reg.Gender,
        dateOfBirth: payload.dateOfBirth || reg.DateOfBirth,
        address: payload.address || reg.Address,
        courseId: payload.courseId || reg.CourseId,
        sessionId: payload.sessionId || reg.SessionId,
      };
      if (reg.EnquiryId) {
        await enquiryRepo.updateStatus(collegeId, reg.EnquiryId, 'CONVERTED', txReq);
      }
    }

    if (payload.departmentId) await assertIdsInCollege(collegeId, 'Departments', [payload.departmentId], txReq);
    if (payload.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [payload.specializationId], txReq);
    if (payload.admissionTypeId) await assertIdsInCollege(collegeId, 'AdmissionTypes', [payload.admissionTypeId], txReq);
    if (payload.studentCategoryId) await assertIdsInCollege(collegeId, 'StudentCategories', [payload.studentCategoryId], txReq);
    if (payload.houseId) await assertIdsInCollege(collegeId, 'StudentHouses', [payload.houseId], txReq);
    if (payload.shiftId) await assertIdsInCollege(collegeId, 'Shifts', [payload.shiftId], txReq);
    const { resolvedBatch } = await assertAcademicHierarchy(
      collegeId,
      {
        sessionId: payload.sessionId,
        courseId: payload.courseId,
        batchId: payload.batchId || null,
        classId: payload.classId || null,
        semesterId: payload.semesterId || null,
        sectionId: payload.sectionId || null,
      },
      txReq
    );
    if (resolvedBatch && !payload.admissionBatch) {
      payload.admissionBatch = resolvedBatch.BatchName;
    }

    const admissionNo = await generateNextNumber(collegeId, 'ADMISSION', {}, txReq);
    const created = await admissionRepo.createAdmission(collegeId, payload, admissionNo, actorUser.userId, txReq);

    if (data.customFields) {
      await customFieldRepo.saveEntityValues(collegeId, 'ADMISSION', created.AdmissionId, data.customFields, txReq);
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.ADMISSION,
        actionType: 'CREATE_ADMISSION',
        entityType: 'Admissions',
        entityId: created.AdmissionId,
        newValues: { admissionNo },
      },
      txReq
    );

    return created;
  });
}

/**
 * Approve admission and AUTOMATICALLY create Student Profile + Student User Login Account inside one transaction.
 */
async function decideAdmission(collegeId, admissionId, { approvalStatus, remarks, rollNo, classId, sectionId }, actorUser) {
  const result = await withTransaction(async (txReq) => {
    const admission = await admissionRepo.findById(collegeId, admissionId, txReq);
    if (!admission) throw new NotFoundError('Admission record not found');
    if (admission.ApprovalStatus === 'APPROVED') {
      throw new BadRequestError('Admission is already approved');
    }

    if (approvalStatus === 'REJECTED') {
      const rejected = await admissionRepo.updateApproval(
        collegeId,
        admissionId,
        { approvalStatus: 'REJECTED', approvedByUserId: actorUser.userId, remarks },
        txReq
      );
      return { admission: rejected, student: null, generatedCredentials: null };
    }

    const finalRollNo = rollNo || admission.RollNo || (await generateNextNumber(
      collegeId,
      'ROLLNO',
      { courseCode: admission.CourseCode },
      txReq
    ));

    // Create Student login account with globally unique username scoped by CollegeCode
    const roleRes = await executeQuery(
      `SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'STUDENT' AND IsDeleted = 0`,
      [],
      txReq
    );
    const collegeRes = await executeQuery(
      `SELECT TOP 1 CollegeCode FROM dbo.Colleges WHERE CollegeId = @CollegeId`,
      [{ name: 'CollegeId', type: sql.Int, value: collegeId }],
      txReq
    );
    const collegePrefix = (collegeRes.recordset[0]?.CollegeCode || `c${collegeId}`).toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const baseUsername = `${collegePrefix}.${admission.AdmissionNo}`.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
    const dupCheck = await executeQuery(
      `SELECT TOP 1 UserId FROM dbo.Users WHERE Username = @Username AND IsDeleted = 0`,
      [{ name: 'Username', type: sql.NVarChar(100), value: baseUsername }],
      txReq
    );
    const studentUsername = dupCheck.recordset.length
      ? `${baseUsername}_${Date.now().toString().slice(-4)}`
      : baseUsername;
    const tempPassword = generateTempPassword(10);
    const passwordHash = await hashPassword(tempPassword);

    const user = await collegeRepo.createUserAccount(
      {
        collegeId,
        username: studentUsername,
        email: admission.Email,
        fullName: admission.StudentName,
        phone: admission.MobileNumber,
        passwordHash,
        userType: USER_TYPES.STUDENT,
        roleId: roleRes.recordset[0]?.RoleId || null,
        departmentId: admission.DepartmentId || null,
        mustChangePassword: true,
        createdBy: actorUser.userId,
      },
      txReq
    );

    const stuRes = await executeQuery(
      `INSERT INTO dbo.Students (
        CollegeId, UserId, AdmissionId, AdmissionNo, RollNo, AdmissionBatch, BatchId, SpecializationId,
        AdmissionTypeId, StudentCategoryId, HouseId, ShiftId, StudentName,
        FatherOrGuardianName, MobileNumber, Email, Gender, DateOfBirth, Address,
        CourseId, DepartmentId, SessionId, ClassId, SemesterId, SectionId, Status
      )
      OUTPUT INSERTED.*
      VALUES (
        @CollegeId, @UserId, @AdmissionId, @AdmissionNo, @RollNo, @AdmissionBatch, @BatchId, @SpecializationId,
        @AdmissionTypeId, @StudentCategoryId, @HouseId, @ShiftId, @StudentName,
        @FatherOrGuardianName, @MobileNumber, @Email, @Gender, @DateOfBirth, @Address,
        @CourseId, @DepartmentId, @SessionId, @ClassId, @SemesterId, @SectionId, N'ACTIVE'
      );`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'UserId', type: sql.Int, value: user.UserId },
        { name: 'AdmissionId', type: sql.Int, value: admissionId },
        { name: 'AdmissionNo', type: sql.NVarChar(50), value: admission.AdmissionNo },
        { name: 'RollNo', type: sql.NVarChar(50), value: finalRollNo },
        { name: 'AdmissionBatch', type: sql.NVarChar(50), value: admission.AdmissionBatch || admission.BatchName || null },
        { name: 'BatchId', type: sql.Int, value: admission.BatchId || null },
        { name: 'SpecializationId', type: sql.Int, value: admission.SpecializationId || null },
        { name: 'AdmissionTypeId', type: sql.Int, value: admission.AdmissionTypeId || null },
        { name: 'StudentCategoryId', type: sql.Int, value: admission.StudentCategoryId || null },
        { name: 'HouseId', type: sql.Int, value: admission.HouseId || null },
        { name: 'ShiftId', type: sql.Int, value: admission.ShiftId || null },
        { name: 'StudentName', type: sql.NVarChar(150), value: admission.StudentName },
        { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: admission.FatherOrGuardianName || null },
        { name: 'MobileNumber', type: sql.NVarChar(30), value: admission.MobileNumber },
        { name: 'Email', type: sql.NVarChar(150), value: admission.Email || null },
        { name: 'Gender', type: sql.NVarChar(20), value: admission.Gender || null },
        { name: 'DateOfBirth', type: sql.Date, value: admission.DateOfBirth || null },
        { name: 'Address', type: sql.NVarChar(500), value: admission.Address || null },
        { name: 'CourseId', type: sql.Int, value: admission.CourseId },
        { name: 'DepartmentId', type: sql.Int, value: admission.DepartmentId || null },
        { name: 'SessionId', type: sql.Int, value: admission.SessionId },
        { name: 'ClassId', type: sql.Int, value: classId || admission.ClassId || null },
        { name: 'SemesterId', type: sql.Int, value: admission.SemesterId || null },
        { name: 'SectionId', type: sql.Int, value: sectionId || admission.SectionId || null },
      ],
      txReq
    );
    const student = stuRes.recordset[0];

    const updatedAdmission = await admissionRepo.updateApproval(
      collegeId,
      admissionId,
      {
        approvalStatus: 'APPROVED',
        approvedByUserId: actorUser.userId,
        generatedStudentId: student.StudentId,
        rollNo: finalRollNo,
        remarks,
      },
      txReq
    );

    await createNotification(
      {
        collegeId,
        userId: user.UserId,
        channel: 'IN_APP',
        title: 'Admission Approved',
        message: `Welcome! Your admission (${admission.AdmissionNo}) is approved. Roll No: ${finalRollNo}`,
        relatedEntityType: 'Admissions',
        relatedEntityId: admissionId,
      },
      txReq
    );

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.ADMISSION,
        actionType: 'APPROVE_ADMISSION',
        entityType: 'Admissions',
        entityId: admissionId,
        newValues: { generatedStudentId: student.StudentId, username: studentUsername, rollNo: finalRollNo },
      },
      txReq
    );

    return {
      admission: updatedAdmission,
      admissionMeta: admission,
      student,
      userId: user.UserId,
      generatedCredentials: {
        username: studentUsername,
        temporaryPassword: tempPassword,
      },
    };
  });

  if (result.student && result.admissionMeta?.Email) {
    const email = result.admissionMeta.Email;
    sendBrandedEmailAsync({
      collegeId,
      userId: result.userId,
      to: email,
      templateCode: 'ADMISSION_CONFIRMATION',
      templateData: {
        admissionNo: result.admission.AdmissionNo,
        rollNo: result.student.RollNo,
        studentName: result.student.StudentName,
        courseName: result.admissionMeta.CourseName,
        className: result.admissionMeta.ClassName,
        sectionName: result.admissionMeta.SectionName,
        admissionDate: String(result.admission.AdmissionDate || '').slice(0, 10),
      },
    }).catch(() => {});

    sendBrandedEmailAsync({
      collegeId,
      userId: result.userId,
      to: email,
      templateCode: 'STUDENT_ACCOUNT_CREDENTIALS',
      templateData: {
        studentName: result.student.StudentName,
        username: result.generatedCredentials.username,
        temporaryPassword: result.generatedCredentials.temporaryPassword,
        admissionNo: result.admission.AdmissionNo,
      },
    }).catch(() => {});
  }

  delete result.admissionMeta;
  delete result.userId;
  return result;
}

module.exports = {
  createAdmission,
  decideAdmission,
};
