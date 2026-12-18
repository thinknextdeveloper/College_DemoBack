const { ForbiddenError } = require('../utils/appError');

/**
 * Verify that the target module is enabled for the current college.
 * @param {string} moduleCode
 */
function requireModule(moduleCode) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ForbiddenError('Authentication context missing'));
    }

    if (req.user.isSuperAdmin) {
      return next();
    }

    if (!req.user.enabledModuleCodes.includes(moduleCode)) {
      return next(new ForbiddenError(`Module [${moduleCode}] is disabled for this college`));
    }

    return next();
  };
}

module.exports = { requireModule };
