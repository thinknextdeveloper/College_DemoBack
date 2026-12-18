const ExcelJS = require('exceljs');

async function generateExcelBuffer({ sheetName = 'Report', columns, rows }) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width || 22,
  }));

  sheet.getRow(1).font = { bold: true };
  for (const row of rows) {
    sheet.addRow(row);
  }

  return workbook.xlsx.writeBuffer();
}

async function parseExcelBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headers = [];
  const rows = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell((cell, colNumber) => {
        headers[colNumber] = String(cell.value || '').trim();
      });
      return;
    }
    const item = {};
    let hasValue = false;
    row.eachCell((cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const val = cell.value && typeof cell.value === 'object' && 'text' in cell.value
        ? cell.value.text
        : cell.value;
      item[key] = val != null ? String(val).trim() : '';
      if (item[key]) hasValue = true;
    });
    if (hasValue) rows.push(item);
  });

  return rows;
}

module.exports = {
  generateExcelBuffer,
  parseExcelBuffer,
};
