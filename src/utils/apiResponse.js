function sendSuccess(res, { statusCode = 200, message = 'Success', data = null, meta = null } = {}) {
  const payload = { success: true, message, data };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

function sendCreated(res, data, message = 'Created successfully') {
  return sendSuccess(res, { statusCode: 201, message, data });
}

function sendPaginated(res, { rows, total, page, limit, message = 'Fetched successfully' }) {
  return sendSuccess(res, {
    statusCode: 200,
    message,
    data: rows,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
}

module.exports = {
  sendSuccess,
  sendCreated,
  sendPaginated,
};
