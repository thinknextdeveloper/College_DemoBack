const { z } = require('zod');

const createEnquirySchema = z.object({
  studentName: z.string().trim().min(2).max(150),
  fatherOrGuardianName: z.string().trim().max(150).optional().nullable(),
  mobileNumber: z.string().trim().min(7).max(30),
  email: z.string().email().optional().nullable().or(z.literal('')),
  address: z.string().trim().max(500).optional().nullable(),
  courseId: z.coerce.number().int().positive().optional().nullable(),
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  qualification: z.string().trim().max(150).optional().nullable(),
  enquirySource: z.string().trim().max(80).optional().nullable(),
  assignedCounsellorUserId: z.coerce.number().int().positive().optional().nullable(),
  followUpDate: z.string().optional().nullable().or(z.literal('')),
  remarks: z.string().optional().nullable(),
  status: z.enum(['NEW', 'CONTACTED', 'INTERESTED', 'FOLLOW_UP', 'NOT_INTERESTED', 'REGISTRATION', 'CONVERTED']).optional(),
  customFields: z.record(z.any()).optional(),
});

const createRegistrationSchema = z.object({
  enquiryId: z.coerce.number().int().positive().optional().nullable(),
  studentName: z.string().trim().min(2).max(150).optional(),
  fatherOrGuardianName: z.string().trim().max(150).optional().nullable(),
  mobileNumber: z.string().trim().min(7).max(30).optional(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  gender: z.string().trim().max(20).optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  courseId: z.coerce.number().int().positive(),
  sessionId: z.coerce.number().int().positive(),
  previousQualification: z.string().trim().max(150).optional().nullable(),
  percentageOrCgpa: z.string().trim().max(30).optional().nullable(),
  photoFileId: z.coerce.number().int().positive().optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
  customFields: z.record(z.any()).optional(),
});

const createAdmissionSchema = z.object({
  registrationId: z.coerce.number().int().positive().optional().nullable(),
  studentName: z.string().trim().min(2).max(150).optional(),
  fatherOrGuardianName: z.string().trim().max(150).optional().nullable(),
  mobileNumber: z.string().trim().min(7).max(30).optional(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  courseId: z.coerce.number().int().positive(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  sessionId: z.coerce.number().int().positive(),
  classId: z.coerce.number().int().positive().optional().nullable(),
  semesterId: z.coerce.number().int().positive().optional().nullable(),
  sectionId: z.coerce.number().int().positive().optional().nullable(),
  rollNo: z.string().trim().max(50).optional().nullable(),
  admissionBatch: z.string().trim().max(50).optional().nullable(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  specializationId: z.coerce.number().int().positive().optional().nullable(),
  admissionTypeId: z.coerce.number().int().positive().optional().nullable(),
  studentCategoryId: z.coerce.number().int().positive().optional().nullable(),
  houseId: z.coerce.number().int().positive().optional().nullable(),
  shiftId: z.coerce.number().int().positive().optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
  customFields: z.record(z.any()).optional(),
});

const markAttendanceSchema = z.object({
  sessionId: z.coerce.number().int().positive().optional().nullable(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  classId: z.coerce.number().int().positive().optional().nullable(),
  semesterId: z.coerce.number().int().positive().optional().nullable(),
  sectionId: z.coerce.number().int().positive().optional().nullable(),
  subjectId: z.coerce.number().int().positive().optional().nullable(),
  attendanceDate: z.string().min(8),
  records: z.array(z.object({
    studentId: z.coerce.number().int().positive(),
    status: z.enum(['PRESENT', 'ABSENT', 'LEAVE']),
    remarks: z.string().max(300).optional().nullable(),
  })).min(1),
});

const createAssignmentSchema = z.object({
  sessionId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  classId: z.coerce.number().int().positive(),
  semesterId: z.coerce.number().int().positive().optional().nullable(),
  sectionId: z.coerce.number().int().positive().optional().nullable(),
  subjectId: z.coerce.number().int().positive(),
  targetStudentId: z.coerce.number().int().positive().optional().nullable(),
  staffId: z.coerce.number().int().positive().optional().nullable(),
  title: z.string().trim().min(2).max(200),
  description: z.string().optional().nullable(),
  attachmentFileId: z.coerce.number().int().positive().optional().nullable(),
  startDate: z.string().optional(),
  dueDate: z.string().min(8),
  maxMarks: z.coerce.number().positive().optional(),
});

const createExamSchema = z.object({
  sessionId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  classId: z.coerce.number().int().positive(),
  semesterId: z.coerce.number().int().positive().optional().nullable(),
  subjectId: z.coerce.number().int().positive(),
  examTypeId: z.coerce.number().int().positive().optional().nullable(),
  gradingId: z.coerce.number().int().positive().optional().nullable(),
  passingCriteriaId: z.coerce.number().int().positive().optional().nullable(),
  examName: z.string().trim().min(2).max(150),
  examType: z.enum(['INTERNAL', 'EXTERNAL', 'PRACTICAL']),
  examDate: z.string().min(8),
  maxMarks: z.coerce.number().positive(),
  passingMarks: z.coerce.number().nonnegative(),
});

const createRoleSchema = z.object({
  roleCode: z.string().trim().min(2).max(60),
  roleName: z.string().trim().min(2).max(100),
  description: z.string().max(300).optional().nullable(),
  dataScope: z.enum(['COLLEGE', 'DEPARTMENT', 'ASSIGNED_CLASSES', 'SELF']).optional().default('COLLEGE'),
  parentRoleId: z.coerce.number().int().positive().optional().nullable(),
});

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(150),
  userType: z.enum(['STAFF', 'HOD']).optional().default('STAFF'),
  staffCode: z.string().trim().max(40).optional().nullable(),
  username: z.string().trim().min(3).max(100).optional().nullable(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional().nullable().or(z.literal('')),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  roleId: z.coerce.number().int().positive().optional().nullable(),
  designationId: z.coerce.number().int().positive().optional().nullable(),
  facultyTypeId: z.coerce.number().int().positive().optional().nullable(),
  facultyCategoryId: z.coerce.number().int().positive().optional().nullable(),
  designation: z.string().trim().max(100).optional().nullable(),
  qualification: z.string().trim().max(150).optional().nullable(),
  gender: z.string().trim().max(20).optional().nullable(),
  dateOfBirth: z.string().optional().nullable().or(z.literal('')),
  joiningDate: z.string().optional().nullable().or(z.literal('')),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email('Valid email address is required').max(150).optional().nullable().or(z.literal('')),
  address: z.string().trim().max(500).optional().nullable(),
});

const updateStaffSchema = createStaffSchema.omit({ userType: true, staffCode: true, username: true, password: true, roleId: true }).extend({
  status: z.enum(['ACTIVE', 'INACTIVE', 'RESIGNED']).optional().default('ACTIVE'),
});

const resetStaffPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128).optional().nullable().or(z.literal('')),
});

module.exports = {
  createEnquirySchema,
  createRegistrationSchema,
  createAdmissionSchema,
  markAttendanceSchema,
  createAssignmentSchema,
  createExamSchema,
  createRoleSchema,
  createStaffSchema,
  updateStaffSchema,
  resetStaffPasswordSchema,
};
