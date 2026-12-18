const express = require('express');
const authRoutes = require('./auth.routes');
const superAdminRoutes = require('./superAdmin/superAdmin.routes');
const dashboardRoutes = require('./collegeAdmin/dashboard.routes');
const rbacRoutes = require('./collegeAdmin/rbac.routes');
const academicRoutes = require('./collegeAdmin/academic.routes');
const enquiryRoutes = require('./collegeAdmin/enquiry.routes');
const registrationRoutes = require('./collegeAdmin/registration.routes');
const admissionRoutes = require('./collegeAdmin/admission.routes');
const staffRoutes = require('./collegeAdmin/staff.routes');
const studentRoutes = require('./collegeAdmin/student.routes');
const studentLoginRoutes = require('./collegeAdmin/studentLogin.routes');
const attendanceRoutes = require('./collegeAdmin/attendance.routes');
const assignmentRoutes = require('./collegeAdmin/assignment.routes');
const examinationRoutes = require('./collegeAdmin/examination.routes');
const communicationRoutes = require('./collegeAdmin/communication.routes');
const reportRoutes = require('./collegeAdmin/report.routes');
const settingsRoutes = require('./collegeAdmin/settings.routes');
const staffPanelRoutes = require('./staff/staffPanel.routes');
const studentPanelRoutes = require('./student/studentPanel.routes');
const fileRoutes = require('./shared/file.routes');
const sharedRoutes = require('./shared/shared.routes');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, message: 'Multi-College ERP API is running', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/super-admin', superAdminRoutes);

// College Admin & Permission-Gated ERP Modules
router.use('/college/dashboard', dashboardRoutes);
router.use('/college/rbac', rbacRoutes);
router.use('/college/academic', academicRoutes);
router.use('/college/enquiries', enquiryRoutes);
router.use('/college/registrations', registrationRoutes);
router.use('/college/admissions', admissionRoutes);
router.use('/college/staff', staffRoutes);
router.use('/college/students', studentRoutes);
router.use('/college/student-logins', studentLoginRoutes);
router.use('/college/attendance', attendanceRoutes);
router.use('/college/assignments', assignmentRoutes);
router.use('/college/examinations', examinationRoutes);
router.use('/college/communication', communicationRoutes);
router.use('/college/reports', reportRoutes);
router.use('/college/settings', settingsRoutes);

// Dedicated Staff & Student Panels
router.use('/staff-panel', staffPanelRoutes);
router.use('/student-panel', studentPanelRoutes);

// Shared Services (Files, Search, Notifications)
router.use('/files', fileRoutes);
router.use('/shared', sharedRoutes);

// Future Extensible Module Mount Points (Phase 2: Fees, Hostel, Library, Transport, HR, Inventory)
// router.use('/college/fees', feesRoutes);
// router.use('/college/hostel', hostelRoutes);
// router.use('/college/library', libraryRoutes);

module.exports = router;
