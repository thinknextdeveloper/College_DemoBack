const sharedRepo = require('../repositories/shared.repository');
const commRepo = require('../repositories/communication.repository');

async function globalSearch({ query, isSuperAdmin, collegeId }) {
  const q = String(query || '').trim();
  if (!q) {
    return { students: [], staff: [], enquiries: [] };
  }

  if (isSuperAdmin) {
    const colleges = await sharedRepo.searchColleges(q);
    return { colleges };
  }

  const [students, staff, enquiries] = await Promise.all([
    sharedRepo.searchStudents(collegeId, q),
    sharedRepo.searchStaff(collegeId, q),
    sharedRepo.searchEnquiries(collegeId, q),
  ]);

  return { students, staff, enquiries };
}

async function listNotifications(collegeId, userId) {
  return commRepo.listUserNotifications(collegeId, userId);
}

async function markNotificationAsRead(userId, notificationId) {
  return commRepo.markNotificationRead(userId, notificationId);
}

module.exports = {
  globalSearch,
  listNotifications,
  markNotificationAsRead,
};
