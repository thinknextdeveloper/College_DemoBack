const { z } = require('zod');

const sessionSchema = z.object({
  sessionName: z.string().trim().min(3, 'Session name is required').max(80),
  startDate: z.string().min(8, 'Start date is required'),
  endDate: z.string().min(8, 'End date is required'),
  isCurrent: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
}).refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
  message: 'End date must be on or after start date',
  path: ['endDate'],
});

const departmentSchema = z.object({
  departmentCode: z.string().trim().min(1, 'Department code is required').max(30),
  departmentName: z.string().trim().min(2, 'Department name is required').max(150),
  description: z.string().trim().max(500).optional().nullable(),
  hodUserId: z.coerce.number().int().positive().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const courseSchema = z.object({
  courseCode: z.string().trim().min(1, 'Course code is required').max(30),
  courseName: z.string().trim().min(2, 'Course name is required').max(150),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  durationYears: z.coerce.number().int().min(1).max(10).default(3),
  totalSemesters: z.coerce.number().int().min(1).max(20).default(6),
  isActive: z.boolean().optional().default(true),
});

const classSchema = z.object({
  className: z.string().trim().min(1, 'Class name is required').max(100),
  classCode: z.string().trim().min(1, 'Class code is required').max(30).optional().nullable(),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  courseId: z.coerce.number().int().positive().optional().nullable(),
  sessionId: z.coerce.number().int().positive({ message: 'Academic session is required' }),
  specializationId: z.coerce.number().int().positive().optional().nullable(),
  regulationId: z.coerce.number().int().positive().optional().nullable(),
  shiftId: z.coerce.number().int().positive().optional().nullable(),
  semesterOrYear: z.string().trim().max(40).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const semesterSchema = z.object({
  semesterName: z.string().trim().min(1, 'Semester name is required').max(100),
  semesterNumber: z.coerce.number().int().min(1).max(20).optional().nullable(),
  semesterCode: z.string().trim().min(1, 'Semester code is required').max(30),
  courseId: z.coerce.number().int().positive().optional().nullable(),
  classId: z.coerce.number().int().positive().optional().nullable(),
  sessionId: z.coerce.number().int().positive({ message: 'Academic session is required' }),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  startDate: z.string().optional().nullable().or(z.literal('')),
  endDate: z.string().optional().nullable().or(z.literal('')),
  isActive: z.boolean().optional().default(true),
}).refine((d) => {
  if (d.startDate && d.endDate) return new Date(d.endDate) >= new Date(d.startDate);
  return true;
}, { message: 'End date must be on or after start date', path: ['endDate'] });

const sectionSchema = z.object({
  classId: z.coerce.number().int().positive({ message: 'Class is required' }),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  sectionName: z.string().trim().min(1, 'Section name is required').max(30),
  capacity: z.coerce.number().int().min(1).max(1000).default(60),
  classTeacherStaffId: z.coerce.number().int().positive().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const subjectSchema = z.object({
  subjectName: z.string().trim().min(2, 'Subject name is required').max(150),
  subjectCode: z.string().trim().min(1, 'Subject code is required').max(30),
  departmentId: z.coerce.number().int().positive().optional().nullable(),
  courseId: z.coerce.number().int().positive().optional().nullable(),
  classId: z.coerce.number().int().positive().optional().nullable(),
  semesterId: z.coerce.number().int().positive().optional().nullable(),
  specializationId: z.coerce.number().int().positive().optional().nullable(),
  regulationId: z.coerce.number().int().positive().optional().nullable(),
  subjectType: z.enum(['THEORY', 'PRACTICAL', 'BOTH']).default('THEORY'),
  credits: z.coerce.number().min(0).max(50).default(4),
  maxMarks: z.coerce.number().positive('Maximum marks must be > 0').default(100),
  passingMarks: z.coerce.number().min(0).default(40),
  maxInternalMarks: z.coerce.number().min(0).optional(),
  maxExternalMarks: z.coerce.number().min(0).optional(),
  maxPracticalMarks: z.coerce.number().min(0).optional(),
  syllabusSummary: z.string().optional().nullable(),
  isActive: z.boolean().optional().default(true),
}).refine((d) => Number(d.passingMarks) <= Number(d.maxMarks), {
  message: 'Passing marks cannot exceed maximum marks',
  path: ['passingMarks'],
});

const statusToggleSchema = z.object({
  isActive: z.boolean(),
});

module.exports = {
  sessionSchema,
  departmentSchema,
  courseSchema,
  classSchema,
  semesterSchema,
  sectionSchema,
  subjectSchema,
  statusToggleSchema,
};
