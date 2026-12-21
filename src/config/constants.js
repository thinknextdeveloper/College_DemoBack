const USER_TYPES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  COLLEGE_ADMIN: 'COLLEGE_ADMIN',
  HOD: 'HOD',
  STAFF: 'STAFF',
  STUDENT: 'STUDENT',
  CUSTOM: 'CUSTOM',
};

// Must be declared AFTER USER_TYPES because it reads from it
const LOGIN_TYPES = {
  SUPER_ADMIN: {
    key: 'SUPER_ADMIN',
    title: 'Super Admin Login',
    description: 'Create and manage colleges, plans and global settings.',
    requiresCollegeCode: false,
    userTypes: [USER_TYPES.SUPER_ADMIN],
  },
  COLLEGE_ADMIN: {
    key: 'COLLEGE_ADMIN',
    title: 'College Admin Login',
    description: 'Manage your campus workspace with your college code.',
    requiresCollegeCode: true,
    userTypes: [USER_TYPES.COLLEGE_ADMIN],
  },
  STUDENT: {
    key: 'STUDENT',
    title: 'Student Login',
    description: 'Access your student services and account.',
    requiresCollegeCode: false,   // was true
    userTypes: [USER_TYPES.STUDENT],
  },
};

const DATA_SCOPES = {
  GLOBAL: 'GLOBAL',
  COLLEGE: 'COLLEGE',
  DEPARTMENT: 'DEPARTMENT',
  ASSIGNED_CLASSES: 'ASSIGNED_CLASSES',
  SELF: 'SELF',
};

const MODULE_CODES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  DASHBOARD: 'DASHBOARD',
  ENQUIRY: 'ENQUIRY',
  REGISTRATION: 'REGISTRATION',
  ADMISSION: 'ADMISSION',
  STAFF: 'STAFF',
  STUDENT: 'STUDENT',
  ATTENDANCE: 'ATTENDANCE',
  ASSIGNMENT: 'ASSIGNMENT',
  ACADEMIC: 'ACADEMIC',
  EXAMINATION: 'EXAMINATION',
  COMMUNICATION: 'COMMUNICATION',
  REPORTS: 'REPORTS',
  RBAC: 'RBAC',
  CUSTOM_FIELDS: 'CUSTOM_FIELDS',
  SETTINGS: 'SETTINGS',
  // Future extensible modules
  FEES: 'FEES',
  HOSTEL: 'HOSTEL',
  LIBRARY: 'LIBRARY',
  TRANSPORT: 'TRANSPORT',
  HR_PAYROLL: 'HR_PAYROLL',
  INVENTORY: 'INVENTORY',
};

const PERMISSION_ACTIONS = [
  'VIEW',
  'ADD',
  'EDIT',
  'DELETE',
  'APPROVE',
  'REJECT',
  'EXPORT',
  'PRINT',
  'ASSIGN',
];

const ENQUIRY_STATUSES = [
  'NEW',
  'CONTACTED',
  'INTERESTED',
  'FOLLOW_UP',
  'NOT_INTERESTED',
  'REGISTRATION',
  'CONVERTED',
];

const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'];
const VERIFICATION_STATUSES = ['PENDING', 'VERIFIED', 'REJECTED'];
const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LEAVE'];

const LOGIN_TYPES = {
  SUPER_ADMIN: {
    key: 'SUPER_ADMIN',
    title: 'Super Admin Login',
    description: 'For platform owners. Sign in to create and manage colleges, plans and global settings.',
    requiresCollegeCode: false,
    userTypes: [USER_TYPES.SUPER_ADMIN],
  },
  COLLEGE_ADMIN: {
    key: 'COLLEGE_ADMIN',
    title: 'College Admin Login',
    description: 'For college administrators and staff. Sign in with your college code to manage your campus workspace.',
    requiresCollegeCode: true,
    userTypes: [USER_TYPES.COLLEGE_ADMIN, USER_TYPES.HOD, USER_TYPES.STAFF, USER_TYPES.CUSTOM],
  },
  STUDENT: {
    key: 'STUDENT',
    title: 'Student Login',
    description: 'Sign in with your college code and UID to access your student services and account.',
    requiresCollegeCode: true,
    userTypes: [USER_TYPES.STUDENT],
  },
};

module.exports = {
  USER_TYPES,
  LOGIN_TYPES,
  DATA_SCOPES,
  MODULE_CODES,
  PERMISSION_ACTIONS,
  ENQUIRY_STATUSES,
  APPROVAL_STATUSES,
  VERIFICATION_STATUSES,
  ATTENDANCE_STATUSES,
};