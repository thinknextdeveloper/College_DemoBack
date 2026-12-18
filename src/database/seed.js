const { sql, getPool, closePool } = require('./pool');
const { withTransaction } = require('./transaction');
const { hashPassword } = require('../utils/password.util');
const { MODULE_CODES, PERMISSION_ACTIONS, USER_TYPES, DATA_SCOPES } = require('../config/constants');
const logger = require('../utils/logger');

const MODULES_SEED = [
  { code: MODULE_CODES.SUPER_ADMIN, name: 'Super Admin Control', category: 'CORE', sort: 1, isSystem: 1 },
  { code: MODULE_CODES.DASHBOARD, name: 'College Dashboard', category: 'CORE', sort: 2, isSystem: 1 },
  { code: MODULE_CODES.ENQUIRY, name: 'Enquiry Management', category: 'CORE', sort: 3, isSystem: 0 },
  { code: MODULE_CODES.REGISTRATION, name: 'Registration Management', category: 'CORE', sort: 4, isSystem: 0 },
  { code: MODULE_CODES.ADMISSION, name: 'Admission Management', category: 'CORE', sort: 5, isSystem: 0 },
  { code: MODULE_CODES.STAFF, name: 'Staff Management', category: 'CORE', sort: 6, isSystem: 0 },
  { code: MODULE_CODES.STUDENT, name: 'Student Management', category: 'CORE', sort: 7, isSystem: 0 },
  { code: MODULE_CODES.ATTENDANCE, name: 'Attendance Management', category: 'CORE', sort: 8, isSystem: 0 },
  { code: MODULE_CODES.ASSIGNMENT, name: 'Assignment Management', category: 'CORE', sort: 9, isSystem: 0 },
  { code: MODULE_CODES.ACADEMIC, name: 'Academic Management', category: 'CORE', sort: 10, isSystem: 0 },
  { code: MODULE_CODES.EXAMINATION, name: 'Examination & Results', category: 'CORE', sort: 11, isSystem: 0 },
  { code: MODULE_CODES.COMMUNICATION, name: 'Communication & Notices', category: 'CORE', sort: 12, isSystem: 0 },
  { code: MODULE_CODES.REPORTS, name: 'Reports & Analytics', category: 'CORE', sort: 13, isSystem: 0 },
  { code: MODULE_CODES.RBAC, name: 'Roles & Permissions', category: 'CORE', sort: 14, isSystem: 1 },
  { code: MODULE_CODES.CUSTOM_FIELDS, name: 'Custom Fields & Dynamic Forms', category: 'CORE', sort: 15, isSystem: 0 },
  { code: MODULE_CODES.SETTINGS, name: 'College Settings', category: 'CORE', sort: 16, isSystem: 1 },
  // Future Modules (registered for seamless Phase 2 activation)
  { code: MODULE_CODES.FEES, name: 'Accounts & Fees', category: 'FUTURE', sort: 101, isSystem: 0 },
  { code: MODULE_CODES.HOSTEL, name: 'Hostel Management', category: 'FUTURE', sort: 102, isSystem: 0 },
  { code: MODULE_CODES.LIBRARY, name: 'Library Management', category: 'FUTURE', sort: 103, isSystem: 0 },
  { code: MODULE_CODES.TRANSPORT, name: 'Transport Management', category: 'FUTURE', sort: 104, isSystem: 0 },
  { code: MODULE_CODES.HR_PAYROLL, name: 'HR & Payroll', category: 'FUTURE', sort: 105, isSystem: 0 },
  { code: MODULE_CODES.INVENTORY, name: 'Inventory Management', category: 'FUTURE', sort: 106, isSystem: 0 },
];

async function runSeed() {
  await getPool();

  await withTransaction(async (txReq) => {
    // 1. Seed Modules
    for (const m of MODULES_SEED) {
      const req = txReq();
      req.input('ModuleCode', sql.NVarChar(50), m.code);
      req.input('ModuleName', sql.NVarChar(120), m.name);
      req.input('Category', sql.NVarChar(20), m.category);
      req.input('SortOrder', sql.Int, m.sort);
      req.input('IsSystem', sql.Bit, m.isSystem);
      await req.query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.Modules WHERE ModuleCode = @ModuleCode)
        INSERT INTO dbo.Modules (ModuleCode, ModuleName, Category, SortOrder, IsSystem)
        VALUES (@ModuleCode, @ModuleName, @Category, @SortOrder, @IsSystem);
      `);
    }

    // 2. Seed Granular Permissions for all Modules
    for (const m of MODULES_SEED) {
      for (const action of PERMISSION_ACTIONS) {
        const permKey = `${m.code}.${action}`;
        const req = txReq();
        req.input('ModuleCode', sql.NVarChar(50), m.code);
        req.input('PermissionKey', sql.NVarChar(100), permKey);
        req.input('ActionName', sql.NVarChar(30), action);
        req.input('Description', sql.NVarChar(250), `${action} access for ${m.name}`);
        await req.query(`
          IF NOT EXISTS (SELECT 1 FROM dbo.Permissions WHERE PermissionKey = @PermissionKey)
          INSERT INTO dbo.Permissions (ModuleCode, PermissionKey, ActionName, Description)
          VALUES (@ModuleCode, @PermissionKey, @ActionName, @Description);
        `);
      }
    }

    // 3. Seed Global System Roles
    const globalRoles = [
      { code: 'SUPER_ADMIN', name: 'Super Admin', scope: DATA_SCOPES.GLOBAL },
      { code: 'COLLEGE_ADMIN', name: 'College Admin', scope: DATA_SCOPES.COLLEGE },
      { code: 'HOD', name: 'Head of Department', scope: DATA_SCOPES.DEPARTMENT },
      { code: 'STAFF', name: 'Staff / Faculty', scope: DATA_SCOPES.ASSIGNED_CLASSES },
      { code: 'STUDENT', name: 'Student', scope: DATA_SCOPES.SELF },
    ];

    for (const r of globalRoles) {
      const req = txReq();
      req.input('RoleCode', sql.NVarChar(60), r.code);
      req.input('RoleName', sql.NVarChar(100), r.name);
      req.input('DataScope', sql.NVarChar(30), r.scope);
      await req.query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = @RoleCode AND IsDeleted = 0)
        INSERT INTO dbo.Roles (CollegeId, RoleCode, RoleName, DataScope, IsSystemRole)
        VALUES (NULL, @RoleCode, @RoleName, @DataScope, 1);
      `);
    }

    // Grant all CORE permissions to global COLLEGE_ADMIN template role
    await txReq().query(`
      DECLARE @CollegeAdminRoleId INT = (SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'COLLEGE_ADMIN' AND IsDeleted = 0);
      INSERT INTO dbo.RolePermissions (RoleId, PermissionId, IsAllowed)
      SELECT @CollegeAdminRoleId, p.PermissionId, 1
      FROM dbo.Permissions p
      INNER JOIN dbo.Modules m ON m.ModuleCode = p.ModuleCode
      WHERE m.Category = N'CORE' AND p.ModuleCode <> N'SUPER_ADMIN'
        AND NOT EXISTS (
          SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleId = @CollegeAdminRoleId AND rp.PermissionId = p.PermissionId
        );
    `);

    // Grant default HOD permissions (Department scoped)
    await txReq().query(`
      DECLARE @HodRoleId INT = (SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'HOD' AND IsDeleted = 0);
      INSERT INTO dbo.RolePermissions (RoleId, PermissionId, IsAllowed)
      SELECT @HodRoleId, p.PermissionId, 1
      FROM dbo.Permissions p
      WHERE p.ModuleCode IN (N'DASHBOARD', N'STAFF', N'STUDENT', N'ATTENDANCE', N'ASSIGNMENT', N'ACADEMIC', N'EXAMINATION', N'COMMUNICATION', N'REPORTS')
        AND p.ActionName IN (N'VIEW', N'ADD', N'EDIT', N'APPROVE', N'REJECT', N'EXPORT', N'PRINT', N'ASSIGN')
        AND NOT EXISTS (
          SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleId = @HodRoleId AND rp.PermissionId = p.PermissionId
        );
    `);

    // Grant default STAFF permissions
    await txReq().query(`
      DECLARE @StaffRoleId INT = (SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'STAFF' AND IsDeleted = 0);
      INSERT INTO dbo.RolePermissions (RoleId, PermissionId, IsAllowed)
      SELECT @StaffRoleId, p.PermissionId, 1
      FROM dbo.Permissions p
      WHERE (
        (p.ModuleCode IN (N'DASHBOARD', N'ACADEMIC', N'COMMUNICATION') AND p.ActionName IN (N'VIEW', N'ADD'))
        OR (p.ModuleCode IN (N'ATTENDANCE', N'ASSIGNMENT', N'EXAMINATION') AND p.ActionName IN (N'VIEW', N'ADD', N'EDIT', N'EXPORT', N'PRINT'))
        OR (p.ModuleCode IN (N'STUDENT', N'REPORTS') AND p.ActionName IN (N'VIEW', N'EXPORT', N'PRINT'))
      )
      AND NOT EXISTS (
        SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleId = @StaffRoleId AND rp.PermissionId = p.PermissionId
      );
    `);

    // Grant default STUDENT permissions
    await txReq().query(`
      DECLARE @StudentRoleId INT = (SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'STUDENT' AND IsDeleted = 0);
      INSERT INTO dbo.RolePermissions (RoleId, PermissionId, IsAllowed)
      SELECT @StudentRoleId, p.PermissionId, 1
      FROM dbo.Permissions p
      WHERE (
        (p.ModuleCode IN (N'DASHBOARD', N'STUDENT', N'ATTENDANCE', N'ACADEMIC', N'EXAMINATION', N'COMMUNICATION') AND p.ActionName IN (N'VIEW', N'PRINT'))
        OR (p.ModuleCode = N'ASSIGNMENT' AND p.ActionName IN (N'VIEW', N'ADD'))
      )
      AND NOT EXISTS (
        SELECT 1 FROM dbo.RolePermissions rp WHERE rp.RoleId = @StudentRoleId AND rp.PermissionId = p.PermissionId
      );
    `);

    // 4. Seed Default Super Admin User (only if no SUPER_ADMIN exists)
    const initialPassword = process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!';
    const passwordHash = await hashPassword(initialPassword);
    const saReq = txReq();
    saReq.input('Username', sql.NVarChar(100), 'superadmin');
    saReq.input('Email', sql.NVarChar(150), 'superadmin@erp.local');
    saReq.input('FullName', sql.NVarChar(150), 'Platform Super Admin');
    saReq.input('PasswordHash', sql.NVarChar(255), passwordHash);
    saReq.input('UserType', sql.NVarChar(30), USER_TYPES.SUPER_ADMIN);
    await saReq.query(`
      DECLARE @SuperRoleId INT = (SELECT TOP 1 RoleId FROM dbo.Roles WHERE CollegeId IS NULL AND RoleCode = N'SUPER_ADMIN' AND IsDeleted = 0);
      IF NOT EXISTS (SELECT 1 FROM dbo.Users WHERE UserType = N'SUPER_ADMIN' AND IsDeleted = 0)
      BEGIN
        INSERT INTO dbo.Users (CollegeId, Username, Email, FullName, PasswordHash, UserType, RoleId, IsActive)
        VALUES (NULL, @Username, @Email, @FullName, @PasswordHash, @UserType, @SuperRoleId, 1);
      END
    `);
  });

  logger.info('Seed completed successfully.');
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error('Seed failed:', err);
      await closePool();
      process.exit(1);
    });
}

module.exports = { runSeed };
