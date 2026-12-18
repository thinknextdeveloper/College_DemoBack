function parsePagination(query = {}, allowedSortColumns = ['CreatedAt'], defaultSort = 'CreatedAt') {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const sortBy = allowedSortColumns.includes(query.sortBy) ? query.sortBy : defaultSort;
  const sortDir = String(query.sortDir || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  return { page, limit, offset, sortBy, sortDir };
}

module.exports = { parsePagination };
