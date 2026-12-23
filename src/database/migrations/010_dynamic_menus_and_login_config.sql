/*
  010_dynamic_menus_and_login_config.sql
  Additive, non-destructive migration for database-driven:
  - dbo.Menus (hierarchical dynamic sidebar with ordering, visibility, permissions, module link, college scope)
  - dbo.LoginPortals (database-driven login portal cards & allowed user types)
  - dbo.SystemConfig (global platform branding/settings)
  - dbo.Users.PasswordExpiresAt (nullable; supports dynamic password expiry checks)
*/

-- 1. Optional nullable password expiry column on dbo.Users
IF COL_LENGTH(N'dbo.Users', N'PasswordExpiresAt') IS NULL
BEGIN
  ALTER TABLE dbo.Users ADD PasswordExpiresAt DATETIME2 NULL;
END;

-- 2. Dynamic Menus table
IF OBJECT_ID(N'dbo.Menus', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Menus (
    MenuId INT IDENTITY(1,1) PRIMARY KEY,
    ParentMenuId INT NULL,
    ModuleId INT NULL,
    ModuleCode NVARCHAR(50) NULL,
    PanelKey NVARCHAR(40) NOT NULL,
    MenuName NVARCHAR(100) NOT NULL,
    MenuLabel NVARCHAR(150) NOT NULL,
    RoutePath NVARCHAR(200) NOT NULL,
    Icon NVARCHAR(60) NOT NULL DEFAULT N'Circle',
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsVisible BIT NOT NULL DEFAULT 1,
    IsActive BIT NOT NULL DEFAULT 1,
    RequiredPermission NVARCHAR(100) NULL,
    CollegeId INT NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Menus_ParentMenu FOREIGN KEY (ParentMenuId) REFERENCES dbo.Menus(MenuId),
    CONSTRAINT FK_Menus_Module FOREIGN KEY (ModuleId) REFERENCES dbo.Modules(ModuleId),
    CONSTRAINT FK_Menus_College FOREIGN KEY (CollegeId) REFERENCES dbo.Colleges(CollegeId)
  );
  CREATE INDEX IX_Menus_Panel_Order ON dbo.Menus (PanelKey, CollegeId, DisplayOrder);
  CREATE UNIQUE INDEX UX_Menus_Global_Panel_Name ON dbo.Menus (PanelKey, MenuName) WHERE CollegeId IS NULL;
END;

-- 3. Dynamic Login Portals table
IF OBJECT_ID(N'dbo.LoginPortals', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.LoginPortals (
    PortalId INT IDENTITY(1,1) PRIMARY KEY,
    PortalKey NVARCHAR(40) NOT NULL UNIQUE,
    Title NVARCHAR(120) NOT NULL,
    Description NVARCHAR(300) NOT NULL,
    Icon NVARCHAR(60) NOT NULL DEFAULT N'Building2',
    UsernameLabel NVARCHAR(80) NOT NULL DEFAULT N'Username',
    UsernamePlaceholder NVARCHAR(120) NOT NULL DEFAULT N'Enter username',
    RequiresCollegeCode BIT NOT NULL DEFAULT 1,
    AllowedUserTypesJson NVARCHAR(300) NOT NULL,
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;

-- 4. Global System Config table (public branding/config & global defaults)
IF OBJECT_ID(N'dbo.SystemConfig', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.SystemConfig (
    ConfigKey NVARCHAR(80) PRIMARY KEY,
    ConfigValue NVARCHAR(MAX) NULL,
    Description NVARCHAR(300) NULL,
    IsPublic BIT NOT NULL DEFAULT 0,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;

-- Seed dbo.SystemConfig (idempotent)
MERGE dbo.SystemConfig AS target
USING (VALUES
  (N'PLATFORM_NAME', N'Multi-College ERP', N'Displayed platform brand name on login and global shell', 1),
  (N'PLATFORM_TAGLINE', N'Choose how you want to sign in', N'Subtitle displayed on the login portal selector', 1),
  (N'PLATFORM_THEME_COLOR', N'#1e3a8a', N'Default primary platform theme color', 1),
  (N'PLATFORM_LOGO_URL', N'', N'Optional URL for platform logo displayed on login/global shell', 1)
) AS src (ConfigKey, ConfigValue, Description, IsPublic)
ON target.ConfigKey = src.ConfigKey
WHEN NOT MATCHED THEN
  INSERT (ConfigKey, ConfigValue, Description, IsPublic)
  VALUES (src.ConfigKey, src.ConfigValue, src.Description, src.IsPublic);

-- Seed dbo.LoginPortals (idempotent)
MERGE dbo.LoginPortals AS target
USING (VALUES
  (N'SUPER_ADMIN', N'Super Admin Login', N'For platform owners. Sign in to create and manage colleges, plans and global settings.', N'Shield', N'Username / Email', N'Enter username or email', 0, N'["SUPER_ADMIN"]', 1, 1),
  (N'COLLEGE_ADMIN', N'College Admin Login', N'For college administrators, HODs, staff and custom roles. Sign in with your college code.', N'Building2', N'Username / Email', N'Enter username or email', 1, N'["COLLEGE_ADMIN","HOD","STAFF","CUSTOM"]', 2, 1),
  (N'STUDENT', N'Student Login', N'Sign in with your college code and UID to access your student services and account.', N'GraduationCap', N'Username / UID', N'Enter your UID', 1, N'["STUDENT"]', 3, 1)
) AS src (PortalKey, Title, Description, Icon, UsernameLabel, UsernamePlaceholder, RequiresCollegeCode, AllowedUserTypesJson, DisplayOrder, IsActive)
ON target.PortalKey = src.PortalKey
WHEN NOT MATCHED THEN
  INSERT (PortalKey, Title, Description, Icon, UsernameLabel, UsernamePlaceholder, RequiresCollegeCode, AllowedUserTypesJson, DisplayOrder, IsActive)
  VALUES (src.PortalKey, src.Title, src.Description, src.Icon, src.UsernameLabel, src.UsernamePlaceholder, src.RequiresCollegeCode, src.AllowedUserTypesJson, src.DisplayOrder, src.IsActive);

-- Seed global dbo.Menus for all 4 panels (idempotent, linked to dbo.Modules where applicable)
DECLARE @SeedMenus TABLE (
  PanelKey NVARCHAR(40),
  ModuleCode NVARCHAR(50),
  MenuName NVARCHAR(100),
  MenuLabel NVARCHAR(150),
  RoutePath NVARCHAR(200),
  Icon NVARCHAR(60),
  DisplayOrder INT,
  RequiredPermission NVARCHAR(100)
);

INSERT INTO @SeedMenus VALUES
  -- SUPER_ADMIN panel
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_dashboard', N'Dashboard', N'/super-admin/dashboard', N'LayoutDashboard', 10, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_colleges', N'Colleges', N'/super-admin/colleges', N'Building2', 20, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_users', N'Global Users', N'/super-admin/users', N'Users', 30, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_modules', N'Module Control', N'/super-admin/modules', N'Boxes', 40, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_menus', N'Menu Manager', N'/super-admin/menus', N'ListTree', 45, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_reports', N'College Reports', N'/super-admin/reports', N'BarChart3', 50, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_activity_logs', N'Activity Logs', N'/super-admin/activity-logs', N'FileClock', 60, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_login_history', N'Login History', N'/super-admin/login-history', N'ShieldCheck', 70, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_smtp_manager', N'SMTP Manager', N'/super-admin/smtp-manager', N'Mail', 80, NULL),
  (N'SUPER_ADMIN', N'SUPER_ADMIN', N'sa_backups', N'Backups', N'/super-admin/backups', N'DatabaseBackup', 90, NULL),

  -- COLLEGE_ADMIN / HOD / CUSTOM panel
  (N'COLLEGE_ADMIN', N'DASHBOARD', N'ca_dashboard', N'Dashboard', N'/college-admin/dashboard', N'LayoutDashboard', 10, N'DASHBOARD.VIEW'),
  (N'COLLEGE_ADMIN', N'ENQUIRY', N'ca_enquiries', N'Enquiries', N'/college-admin/enquiries', N'PhoneIncoming', 20, N'ENQUIRY.VIEW'),
  (N'COLLEGE_ADMIN', N'REGISTRATION', N'ca_registrations', N'Registrations', N'/college-admin/registrations', N'ClipboardList', 30, N'REGISTRATION.VIEW'),
  (N'COLLEGE_ADMIN', N'ADMISSION', N'ca_admissions', N'Admissions', N'/college-admin/admissions', N'GraduationCap', 40, N'ADMISSION.VIEW'),
  (N'COLLEGE_ADMIN', N'STUDENT', N'ca_students', N'Students', N'/college-admin/students', N'Users', 50, N'STUDENT.VIEW'),
  (N'COLLEGE_ADMIN', N'STUDENT', N'ca_student_logins', N'Student Login Management', N'/college-admin/student-logins', N'UserCog', 55, N'STUDENT.VIEW'),
  (N'COLLEGE_ADMIN', N'STAFF', N'ca_staff', N'Staff', N'/college-admin/staff', N'UserCheck', 60, N'STAFF.VIEW'),
  (N'COLLEGE_ADMIN', N'ACADEMIC', N'ca_academics', N'Academics', N'/college-admin/academics', N'BookOpen', 70, N'ACADEMIC.VIEW'),
  (N'COLLEGE_ADMIN', N'ATTENDANCE', N'ca_attendance', N'Attendance', N'/college-admin/attendance', N'CalendarCheck', 80, N'ATTENDANCE.VIEW'),
  (N'COLLEGE_ADMIN', N'ASSIGNMENT', N'ca_assignments', N'Assignments', N'/college-admin/assignments', N'FileText', 90, N'ASSIGNMENT.VIEW'),
  (N'COLLEGE_ADMIN', N'EXAMINATION', N'ca_examinations', N'Examinations', N'/college-admin/examinations', N'Award', 100, N'EXAMINATION.VIEW'),
  (N'COLLEGE_ADMIN', N'COMMUNICATION', N'ca_communication', N'Communication', N'/college-admin/communication', N'Megaphone', 110, N'COMMUNICATION.VIEW'),
  (N'COLLEGE_ADMIN', N'REPORTS', N'ca_reports', N'Reports', N'/college-admin/reports', N'BarChart3', 120, N'REPORTS.VIEW'),
  (N'COLLEGE_ADMIN', N'RBAC', N'ca_rbac', N'Roles & Permissions', N'/college-admin/rbac', N'KeyRound', 130, N'RBAC.VIEW'),
  (N'COLLEGE_ADMIN', N'SETTINGS', N'ca_settings', N'Custom Fields & Settings', N'/college-admin/settings', N'Settings', 140, N'SETTINGS.VIEW'),

  -- STAFF / HOD panel
  (N'STAFF', N'DASHBOARD', N'stf_dashboard', N'My Dashboard', N'/staff/dashboard', N'LayoutDashboard', 10, NULL),
  (N'STAFF', N'STUDENT', N'stf_students', N'My Students', N'/staff/students', N'Users', 20, N'STUDENT.VIEW'),
  (N'STAFF', N'ATTENDANCE', N'stf_attendance', N'Mark Attendance', N'/staff/attendance', N'CalendarCheck', 30, N'ATTENDANCE.ADD'),
  (N'STAFF', N'ASSIGNMENT', N'stf_assignments', N'Assignments', N'/staff/assignments', N'FileText', 40, N'ASSIGNMENT.VIEW'),
  (N'STAFF', N'EXAMINATION', N'stf_marks', N'Marks Entry', N'/staff/marks', N'Award', 50, N'EXAMINATION.VIEW'),
  (N'STAFF', N'COMMUNICATION', N'stf_schedule', N'Timetable & Notices', N'/staff/schedule', N'Calendar', 60, N'COMMUNICATION.VIEW'),
  (N'STAFF', NULL, N'stf_leaves', N'My Leaves', N'/staff/leaves', N'Clock', 70, NULL),

  -- STUDENT panel
  (N'STUDENT', NULL, N'stu_dashboard', N'My Dashboard', N'/student/dashboard', N'LayoutDashboard', 10, NULL),
  (N'STUDENT', NULL, N'stu_profile', N'Profile & Admission', N'/student/profile', N'User', 20, NULL),
  (N'STUDENT', N'ATTENDANCE', N'stu_attendance', N'My Attendance', N'/student/attendance', N'CalendarCheck', 30, NULL),
  (N'STUDENT', N'ASSIGNMENT', N'stu_assignments', N'My Assignments', N'/student/assignments', N'FileText', 40, NULL),
  (N'STUDENT', N'EXAMINATION', N'stu_results', N'Exams & Results', N'/student/results', N'Award', 50, NULL),
  (N'STUDENT', NULL, N'stu_schedule', N'Timetable & Notices', N'/student/schedule', N'Calendar', 60, NULL),
  (N'STUDENT', NULL, N'stu_account', N'Leave & Password', N'/student/account', N'KeyRound', 70, NULL);

INSERT INTO dbo.Menus (ParentMenuId, ModuleId, ModuleCode, PanelKey, MenuName, MenuLabel, RoutePath, Icon, DisplayOrder, IsVisible, IsActive, RequiredPermission, CollegeId)
SELECT NULL, m.ModuleId, s.ModuleCode, s.PanelKey, s.MenuName, s.MenuLabel, s.RoutePath, s.Icon, s.DisplayOrder, 1, 1, s.RequiredPermission, NULL
FROM @SeedMenus s
LEFT JOIN dbo.Modules m ON m.ModuleCode = s.ModuleCode
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.Menus existing
  WHERE existing.CollegeId IS NULL
    AND existing.PanelKey = s.PanelKey
    AND existing.MenuName = s.MenuName
);
