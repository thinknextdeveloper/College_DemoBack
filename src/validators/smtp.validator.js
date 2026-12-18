const { z } = require('zod');

const saveSmtpConfigSchema = z.object({
  configName: z.string().trim().min(2).max(100).default('erp_demo'),
  provider: z.enum(['GMAIL', 'CUSTOM']).default('GMAIL'),
  host: z.string().trim().min(2).max(200).default('smtp.gmail.com'),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  encryptionType: z.enum(['STARTTLS', 'SSL_TLS', 'NONE']).default('STARTTLS'),
  secure: z.boolean().default(false),
  username: z.string().trim().email('Valid email/username is required').max(200),
  password: z.string().max(256).optional().nullable(),
  fromEmail: z.string().trim().email('Valid From Email is required').max(200).optional().nullable(),
  fromName: z.string().trim().min(2).max(150).default('Multi-College ERP'),
  isDefault: z.boolean().default(true),
  isEnabled: z.boolean().default(true),
});

const sendTestEmailSchema = z.object({
  recipientEmail: z.string().trim().email('Valid test recipient email is required'),
  subject: z.string().trim().min(2).max(200).optional(),
  confirmSend: z.literal(true, {
    errorMap: () => ({ message: 'Explicit confirmation (confirmSend: true) is required to send a test email' }),
  }),
});

module.exports = {
  saveSmtpConfigSchema,
  sendTestEmailSchema,
};
