const { withTransaction } = require('../database/transaction');
const regRepo = require('../repositories/registration.repository');
const enquiryRepo = require('../repositories/enquiry.repository');
const customFieldRepo = require('../repositories/customField.repository');
const auditRepo = require('../repositories/audit.repository');
const { generateNextNumber } = require('./numbering.service');
const { sendBrandedEmailAsync } = require('./email.service');
const { NotFoundError } = require('../utils/appError');
const { MODULE_CODES } = require('../config/constants');

async function createRegistration(collegeId, data, actorUser) {
  const created = await withTransaction(async (txReq) => {
    let payload = { ...data };
    if (data.enquiryId) {
      const enq = await enquiryRepo.findById(collegeId, data.enquiryId, txReq);
      if (!enq) throw new NotFoundError('Source enquiry not found');
      payload = {
        ...payload,
        studentName: payload.studentName || enq.StudentName,
        fatherOrGuardianName: payload.fatherOrGuardianName || enq.FatherOrGuardianName,
        mobileNumber: payload.mobileNumber || enq.MobileNumber,
        email: payload.email || enq.Email,
        address: payload.address || enq.Address,
        courseId: payload.courseId || enq.CourseId,
        sessionId: payload.sessionId || enq.SessionId,
        previousQualification: payload.previousQualification || enq.Qualification,
      };
      await enquiryRepo.updateStatus(collegeId, data.enquiryId, 'REGISTRATION', txReq);
    }

    const regNo = await generateNextNumber(collegeId, 'REGISTRATION', {}, txReq);
    const createdRow = await regRepo.createRegistration(collegeId, payload, regNo, actorUser.userId, txReq);

    if (data.customFields) {
      await customFieldRepo.saveEntityValues(collegeId, 'REGISTRATION', createdRow.RegistrationId, data.customFields, txReq);
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.REGISTRATION,
        actionType: 'CREATE_REGISTRATION',
        entityType: 'Registrations',
        entityId: createdRow.RegistrationId,
        newValues: { registrationNo: regNo },
      },
      txReq
    );

    return createdRow;
  });

  if (created.Email) {
    const detailed = await regRepo.findById(collegeId, created.RegistrationId);
    sendBrandedEmailAsync({
      collegeId,
      to: created.Email,
      templateCode: 'REGISTRATION_CONFIRMATION',
      templateData: {
        registrationNo: created.RegistrationNo,
        studentName: created.StudentName,
        courseName: detailed?.CourseName || '-',
        sessionName: detailed?.SessionName || '-',
        status: created.ApprovalStatus,
      },
    }).catch(() => {});
  }

  return created;
}

module.exports = { createRegistration };
