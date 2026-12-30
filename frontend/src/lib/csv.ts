/** One CSV cell. Customers type some of these values, and a spreadsheet runs text that starts with = + - or @ as a formula. */
const csvCell = (value: string | number): string => {
  const text = typeof value === 'string' && /^\s*[=+\-@]|^[\t\r]/.test(value) ? `'${value}` : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

export const toCsv = (rows: (string | number)[][]): string => rows.map((row) => row.map(csvCell).join(',')).join('\n');
