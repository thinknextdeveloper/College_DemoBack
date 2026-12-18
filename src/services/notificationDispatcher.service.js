const { sql, executeQuery } = require('../database/queryExecutor');
const { sendBrandedEmailAsync } = require('./email.service');

/**
 * Create an in-app notification record and optionally dispatch a branded email asynchronously.
 * External notifications use EMAIL ONLY via Nodemailer SMTP.
 */
async function createNotification(
  {
    collegeId = null,
    userId,
    channel = 'IN_APP',
    title,
    message,
    relatedEntityType = null,
    relatedEntityId = null,
    emailTemplateCode = null,
    emailData = null,
    recipientEmail = null,
  },
  txReq = null
) {
  await executeQuery(
    `INSERT INTO dbo.Notifications (CollegeId, UserId, Channel, Title, Message, RelatedEntityType, RelatedEntityId, DeliveryStatus)
     VALUES (@CollegeId, @UserId, @Channel, @Title, @Message, @RelatedEntityType, @RelatedEntityId, @DeliveryStatus);`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId || null },
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'Channel', type: sql.NVarChar(20), value: channel === 'EMAIL' ? 'EMAIL' : 'IN_APP' },
      { name: 'Title', type: sql.NVarChar(200), value: title },
      { name: 'Message', type: sql.NVarChar(1000), value: message },
      { name: 'RelatedEntityType', type: sql.NVarChar(50), value: relatedEntityType },
      { name: 'RelatedEntityId', type: sql.Int, value: relatedEntityId },
      { name: 'DeliveryStatus', type: sql.NVarChar(20), value: 'SENT' },
    ],
    txReq
  );

  if (emailTemplateCode && recipientEmail) {
    await sendBrandedEmailAsync({
      collegeId,
      userId,
      to: recipientEmail,
      templateCode: emailTemplateCode,
      templateData: emailData || {},
    });
  }
}

module.exports = { createNotification };
