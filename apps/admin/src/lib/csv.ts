type Cell = string | number | null;

/** A cell a spreadsheet would run as a formula stays text. */
const cellOf = (value: Cell): string => {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /["\t\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const toCsv = (rows: readonly (readonly Cell[])[]): string =>
  `${rows.map((row) => row.map(cellOf).join('\t')).join('\r\n')}\r\n`;

/** Tabs in UTF-16: the one form Excel splits into columns whatever separator the language of the computer uses. */
export const downloadCsv = (fileName: string, rows: readonly (readonly Cell[])[]): void => {
  const text = `\u{FEFF}${toCsv(rows)}`;
  const bytes = new DataView(new ArrayBuffer(text.length * 2));
  for (let index = 0; index < text.length; index += 1) bytes.setUint16(index * 2, text.charCodeAt(index), true);
  const address = URL.createObjectURL(new Blob([bytes], { type: 'text/csv;charset=utf-16le' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(address);
};
