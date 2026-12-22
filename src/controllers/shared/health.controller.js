const getHealth = (_req, res) => {
  res.json({
    success: true,
    message: 'Multi-College ERP API is running',
    timestamp: new Date().toISOString(),
  });
};

module.exports = {
  getHealth,
};
