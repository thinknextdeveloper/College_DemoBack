const { withTransaction } = require('../database/transaction');
const enquiryRepo = require('../repositories/enquiry.repository');
const customFieldRepo = require('../repositories/customField.repository');
const auditRepo = require('../repositories/audit.repository');
const { generateNextNumber } = require('./numbering.service');
const { NotFoundError } = require('../utils/appError');
const { MODULE_CODES } = require('../config/constants');

async function createEnquiry(collegeId, data, actorUser) {
  return withTransaction(async (txReq) => {
    const duplicate = await enquiryRepo.checkDuplicate(collegeId, data.mobileNumber, data.email);
    const enquiryNo = await generateNextNumber(collegeId, 'ENQUIRY', {}, txReq);
    const created = await enquiryRepo.createEnquiry(collegeId, data, enquiryNo, Boolean(duplicate), actorUser.userId, txReq);

    if (data.customFields) {
      await customFieldRepo.saveEntityValues(collegeId, 'ENQUIRY', created.EnquiryId, data.customFields, txReq);
    }

    await auditRepo.logActivity(
      {
        collegeId,
        userId: actorUser.userId,
        moduleCode: MODULE_CODES.ENQUIRY,
        actionType: 'CREATE_ENQUIRY',
        entityType: 'Enquiries',
        entityId: created.EnquiryId,
        newValues: { enquiryNo, duplicateWarning: Boolean(duplicate) },
      },
      txReq
    );

    return { enquiry: created, duplicateWarning: duplicate || null };
  });
}

async function addFollowup(collegeId, enquiryId, data, actorUser) {
  return withTransaction(async (txReq) => {
    const existing = await enquiryRepo.findById(collegeId, enquiryId, txReq);
    if (!existing) throw new NotFoundError('Enquiry not found');

    const followup = await enquiryRepo.addFollowup(collegeId, enquiryId, data, actorUser.userId, txReq);
    if (data.outcomeStatus) {
      await enquiryRepo.updateStatus(collegeId, enquiryId, data.outcomeStatus, txReq);
    }
    return followup;
  });
}

module.exports = { createEnquiry, addFollowup };
