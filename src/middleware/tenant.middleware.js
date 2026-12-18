const { ForbiddenError } = require('../utils/appError');
const auditRepo = require('../repositories/audit.repository');
const { MODULE_CODES } = require('../config/constants');

/**
 * Enforce strict CollegeId-based multi-tenant isolation.
 * - Non-SuperAdmin users are permanently locked to req.user.collegeId from their verified token.
 * - Any mismatched collegeId supplied by client in body/query/params is rejected with 403 and audited.
 */
function enforceCollegeIsolation(req, _res, next) {
  if (!req.user) {
    return next(new ForbiddenError('Authentication context missing'));
  }

  if (req.user.isSuperAdmin) {
    const paramCollegeId = req.params.collegeId ? parseInt(req.params.collegeId, 10) : null;
    req.tenant = {
      collegeId: Number.isInteger(paramCollegeId) ? paramCollegeId : null,
      isSuperAdmin: true,
    };
    return next();
  }

  if (!req.user.collegeId) {
    return next(new ForbiddenError('User is not bound to a valid college'));
  }

  const clientSuppliedCollegeId =
    req.body?.collegeId ?? req.query?.collegeId ?? req.params?.collegeId;

  if (
    clientSuppliedCollegeId !== undefined &&
    clientSuppliedCollegeId !== null &&
    String(clientSuppliedCollegeId).trim() !== '' &&
    parseInt(clientSuppliedCollegeId, 10) !== req.user.collegeId
  ) {
    auditRepo.logActivity({
      collegeId: req.user.collegeId,
      userId: req.user.userId,
      moduleCode: MODULE_CODES.SETTINGS,
      actionType: 'CROSS_TENANT_ATTEMPT',
      entityType: 'Security',
      entityId: String(clientSuppliedCollegeId),
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    }).catch(() => {});

    return next(new ForbiddenError('Cross-college data access is strictly prohibited'));
  }

  req.tenant = {
    collegeId: req.user.collegeId,
    isSuperAdmin: false,
  };
  return next();
}

function requireSuperAdmin(req, _res, next) {
  if (!req.user?.isSuperAdmin) {
    return next(new ForbiddenError('Super Admin access required'));
  }
  return next();
}

module.exports = {
  enforceCollegeIsolation,
  requireSuperAdmin,
};
