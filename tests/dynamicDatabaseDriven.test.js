const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const nodemailer = require('nodemailer');
const app = require('../src/app');
const { verifyConnection, closePool } = require('../src/database/pool');
const { sql, executeQuery } = require('../src/database/queryExecutor');
const emailService = require('../src/services/email.service');

let server;
let baseUrl;

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null && !(body instanceof Buffer)) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? (body instanceof Buffer ? body : JSON.stringify(body)) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, contentType };
}

test.before(async () => {
  emailService.setTransportForTesting(nodemailer.createTransport({ jsonTransport: true }));
  await verifyConnection();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.after(async () => {
  await emailService.flushPendingEmailTasks();
  emailService.resetTransportForTesting();
  if (server) await new Promise((resolve) => server.close(resolve));
  await closePool();
});

test('Dynamic Database-Driven ERP: Portals, Email Login, Expiry, Dynamic Menus, RBAC, Module Gating & Student Isolation', async () => {
  const suffix = Date.now().toString().slice(-6);
  const codeA = `DYNA${suffix}`;
  const codeB = `DYNB${suffix}`;

  // 1. Public login portals & platform config from SQL Server
  const portalsRes = await api('/auth/login-types');
  assert.equal(portalsRes.status, 200);
  assert.ok(Array.isArray(portalsRes.data.data) && portalsRes.data.data.length >= 2);
  assert.ok(portalsRes.data.data.some((p) => p.key === 'SUPER_ADMIN'));
  assert.ok(portalsRes.data.data.some((p) => p.key === 'COLLEGE_ADMIN'));

  const cfgRes = await api('/auth/config');
  assert.equal(cfgRes.status, 200);
  assert.ok(cfgRes.data.data.PLATFORM_NAME);

  // 2. Super Admin login & dynamic menus returned
  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { username: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!', loginType: 'SUPER_ADMIN' },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.data.accessToken;
  assert.ok(Array.isArray(saLogin.data.data.user.menus) && saLogin.data.data.user.menus.length >= 8);
  assert.ok(saLogin.data.data.user.menus.some((m) => m.path === '/super-admin/menus'));
  assert.ok(saLogin.data.data.user.homeRoute);

  // 3. Create Colleges A and B
  const colA = (await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeA,
      name: `Dynamic College A ${suffix}`,
      adminUsername: `dynadmA_${suffix}`,
      adminFullName: 'Dynamic Admin A',
      adminEmail: `dynadmA_${suffix}@example.edu`,
      adminPassword: 'Password@123',
    },
  })).data.data.college;
  const colB = (await api('/super-admin/colleges', {
    method: 'POST',
    token: saToken,
    body: {
      collegeCode: codeB,
      name: `Dynamic College B ${suffix}`,
      adminUsername: `dynadmB_${suffix}`,
      adminFullName: 'Dynamic Admin B',
      adminPassword: 'Password@123',
    },
  })).data.data.college;

  // 4. Login via EMAIL (instead of username) works dynamically from SQL Server
  const admALoginEmail = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `dynadmA_${suffix}@example.edu`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  });
  assert.equal(admALoginEmail.status, 200, JSON.stringify(admALoginEmail.data));
  const admAToken = admALoginEmail.data.data.accessToken;

  // 5. Dynamic custom role + permission assignment + user login -> dynamic menus & homeRoute
  const roleRes = await api('/college/rbac/roles', {
    method: 'POST',
    token: admAToken,
    body: { roleCode: `MOD_VIEW_${suffix}`, roleName: `Module Viewer ${suffix}`, dataScope: 'COLLEGE' },
  });
  assert.equal(roleRes.status, 201);
  const roleId = roleRes.data.data.RoleId;

  const permsRes = await api('/college/rbac/permissions', { token: admAToken });
  const enquiryView = permsRes.data.data.find((p) => p.PermissionKey === 'ENQUIRY.VIEW');
  const assignView = permsRes.data.data.find((p) => p.PermissionKey === 'ASSIGNMENT.VIEW');
  assert.ok(enquiryView && assignView);

  const assignRolePerms = await api(`/college/rbac/roles/${roleId}/permissions`, {
    method: 'PUT',
    token: admAToken,
    body: { permissions: [{ permissionId: enquiryView.PermissionId, isAllowed: true }, { permissionId: assignView.PermissionId, isAllowed: true }] },
  });
  assert.equal(assignRolePerms.status, 200);

  const customUserRes = await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: {
      collegeId: colA.CollegeId,
      userType: 'CUSTOM',
      roleId,
      username: `dyncustom_${suffix}`,
      fullName: 'Dynamic Custom User',
      password: 'Password@123',
    },
  });
  assert.equal(customUserRes.status, 201);
  const customUserId = customUserRes.data.data.UserId;

  const customLogin1 = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `dyncustom_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  });
  assert.equal(customLogin1.status, 200);
  const menuPaths1 = customLogin1.data.data.user.menus.map((m) => m.path);
  assert.ok(menuPaths1.includes('/college-admin/enquiries'));
  assert.ok(menuPaths1.includes('/college-admin/assignments'));
  assert.equal(menuPaths1.includes('/college-admin/staff'), false);
  assert.equal(customLogin1.data.data.user.homeRoute, '/college-admin/enquiries');

  // 6. Remove ENQUIRY.VIEW permission -> menu disappears & API returns 403
  await api(`/college/rbac/roles/${roleId}/permissions`, {
    method: 'PUT',
    token: admAToken,
    body: { permissions: [{ permissionId: assignView.PermissionId, isAllowed: true }] },
  });
  const customRefresh = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: customLogin1.data.data.refreshToken },
  });
  assert.equal(customRefresh.status, 200);
  const menuPaths2 = customRefresh.data.data.user.menus.map((m) => m.path);
  assert.equal(menuPaths2.includes('/college-admin/enquiries'), false);
  const blockedEnquiry = await api('/college/enquiries', { token: customRefresh.data.data.accessToken });
  assert.equal(blockedEnquiry.status, 403);

  // 7. Disable ASSIGNMENT module for College A -> menu disappears & API returns 403
  await api(`/super-admin/colleges/${colA.CollegeId}/modules`, {
    method: 'PUT',
    token: saToken,
    body: { modules: [{ moduleCode: 'ASSIGNMENT', isEnabled: false }] },
  });
  const customAfterModDisable = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: customRefresh.data.data.refreshToken },
  });
  assert.equal(customAfterModDisable.data.data.user.menus.some((m) => m.moduleCode === 'ASSIGNMENT'), false);
  const blockedAsg = await api('/college/assignments', { token: customAfterModDisable.data.data.accessToken });
  assert.equal(blockedAsg.status, 403);

  // 8. Dynamic menu create + reorder (college-specific override isolated to College A)
  const parentMenu = await api('/menus', {
    method: 'POST',
    token: admAToken,
    body: {
      panelKey: 'COLLEGE_ADMIN',
      menuName: `custom_group_${suffix}`,
      menuLabel: 'Custom Ops Group',
      routePath: '/college-admin/dashboard',
      icon: 'Folder',
      displayOrder: 200,
    },
  });
  assert.equal(parentMenu.status, 201);
  const childMenu = await api('/menus', {
    method: 'POST',
    token: admAToken,
    body: {
      panelKey: 'COLLEGE_ADMIN',
      parentMenuId: parentMenu.data.data.MenuId,
      menuName: `custom_child_${suffix}`,
      menuLabel: 'Custom Child Item',
      routePath: '/college-admin/reports',
      icon: 'FileText',
      displayOrder: 1,
    },
  });
  assert.equal(childMenu.status, 201);

  await api('/menus/reorder', {
    method: 'PATCH',
    token: admAToken,
    body: { items: [{ menuId: parentMenu.data.data.MenuId, displayOrder: 5 }] },
  });

  const admAMenus = await api('/menus/my', { token: admAToken });
  assert.equal(admAMenus.status, 200);
  const firstMenu = admAMenus.data.data.menus[0];
  assert.equal(firstMenu.label, 'Custom Ops Group');
  assert.equal(firstMenu.children.length, 1);

  // College B must NOT see College A's custom menu
  const admBLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeB, username: `dynadmB_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  });
  const admBMenus = await api('/menus/my', { token: admBLogin.data.data.accessToken });
  assert.equal(admBMenus.data.data.menus.some((m) => m.name === `custom_group_${suffix}`), false);

  // 9. Password expiry enforcement (403)
  await executeQuery(
    `UPDATE dbo.Users SET PasswordExpiresAt = DATEADD(DAY, -1, SYSUTCDATETIME()) WHERE UserId = @UserId`,
    [{ name: 'UserId', type: sql.Int, value: customUserId }]
  );
  const expiredLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `dyncustom_${suffix}`, password: 'Password@123', loginType: 'COLLEGE_ADMIN' },
  });
  assert.equal(expiredLogin.status, 403);

  // 10. Verify STUDENT is strictly blocked from College Admin dashboard, students directory, and academic admin APIs
  const ses = (await api('/college/academic/sessions', { method: 'POST', token: admAToken, body: { sessionName: `2026-27-${suffix}`, startDate: '2026-07-01', endDate: '2027-06-30', isCurrent: true } })).data.data;
  const crs = (await api('/college/academic/courses', { method: 'POST', token: admAToken, body: { courseCode: `C${suffix}`, courseName: `Course ${suffix}`, durationYears: 3, totalSemesters: 6 } })).data.data;
  const stu = (await api('/college/students', { method: 'POST', token: admAToken, body: { studentName: 'Dyn Student', mobileNumber: '9876543211', courseId: crs.CourseId, sessionId: ses.SessionId, rollNo: `DR${suffix}` } })).data.data;
  await api('/super-admin/users', {
    method: 'POST',
    token: saToken,
    body: { collegeId: colA.CollegeId, userType: 'STUDENT', studentId: stu.StudentId, username: `dynstu_${suffix}`, fullName: 'Dyn Student', password: 'Password@123' },
  });
  const stuLogin = await api('/auth/login', {
    method: 'POST',
    body: { collegeCode: codeA, username: `dynstu_${suffix}`, password: 'Password@123', loginType: 'STUDENT' },
  });
  assert.equal(stuLogin.status, 200);
  const stuTok = stuLogin.data.data.accessToken;
  assert.equal((await api('/college/dashboard', { token: stuTok })).status, 403);
  assert.equal((await api('/college/students', { token: stuTok })).status, 403);
  assert.equal((await api('/college/academic/sessions', { token: stuTok })).status, 403);
  assert.equal((await api('/student-panel/dashboard', { token: stuTok })).status, 200);

  // 11. Verify database-driven metadata APIs (Migration 011)
  const acCfg = await api('/metadata/academic-config', { token: admAToken });
  assert.equal(acCfg.status, 200);
  assert.equal(acCfg.data.data.categories.length, 5);
  assert.equal(Object.keys(acCfg.data.data.masters).length, 28);
  assert.ok(acCfg.data.data.lookupUrls.length >= 20);
  assert.ok(acCfg.data.data.exportableKeys.includes('subjects'));
  assert.ok(acCfg.data.data.importableKeys.includes('departments'));

  const rptMeta = await api('/metadata/reports?scope=COLLEGE', { token: admAToken });
  assert.equal(rptMeta.status, 200);
  assert.equal(rptMeta.data.data.length, 12);

  const lkpMeta = await api('/metadata/lookups?types=SUBJECT_TYPE,DAY_OF_WEEK,ACTIVE_FILTER', { token: admAToken });
  assert.equal(lkpMeta.status, 200);
  assert.equal(lkpMeta.data.data.SUBJECT_TYPE.length, 3);
  assert.equal(lkpMeta.data.data.DAY_OF_WEEK.length, 6);

  const caWidgets = await api('/metadata/dashboard-widgets?panelKey=COLLEGE_ADMIN', { token: admAToken });
  assert.equal(caWidgets.status, 200);
  assert.equal(caWidgets.data.data.length, 12);

  const saWidgets = await api('/metadata/dashboard-widgets?panelKey=SUPER_ADMIN', { token: saToken });
  assert.equal(saWidgets.status, 200);
  assert.equal(saWidgets.data.data.length, 5);
});
