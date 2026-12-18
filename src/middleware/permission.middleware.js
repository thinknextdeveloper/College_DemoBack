const { ForbiddenError } = require('../utils/appError');

/**
 * Enforce backend API permission check against dynamic RolePermissions + UserPermissions.
 * @param {string|string[]} requiredPermissionKeys
 */
function requirePermission(requiredPermissionKeys) {
  const keys = Array.isArray(requiredPermissionKeys)
    ? requiredPermissionKeys
    : [requiredPermissionKeys];

  return (req, _res, next) => {
    if (!req.user) {
      return next(new ForbiddenError('Authentication required'));
    }

    if (req.user.isSuperAdmin) {
      req.permissionContext = { fieldRestrictions: null, dataScope: 'GLOBAL' };
      return next();
    }

    const matchedKey = keys.find((key) => req.user.permissions?.[key]?.allowed === true);
    if (!matchedKey) {
      return next(new ForbiddenError(`Missing required permission: ${keys.join(' or ')}`));
    }

    const permMeta = req.user.permissions[matchedKey];
    req.permissionContext = {
      permissionKey: matchedKey,
      fieldRestrictions: permMeta.fieldRestrictions || null,
      dataScope: permMeta.dataScopeOverride || req.user.dataScope,
    };

    return next();
  };
}

function requireUserTypes(allowedTypes = []) {
  return (req, _res, next) => {
    if (!req.user) return next(new ForbiddenError('Authentication required'));
    if (!allowedTypes.includes(req.user.userType)) {
      return next(new ForbiddenError('Your panel role is not authorized for this resource'));
    }
    return next();
  };
}

module.exports = {
  requirePermission,
  requireUserTypes,
};
