// Styled Excel (.xlsx) reports built in the browser: a title block, a dark header row, banded rows, money and percent
// formats, frozen headers and filters. ExcelJS is loaded only when the admin exports, so pages do not carry it.

export type CellFormat = 'vnd' | 'int' | 'pct' | 'decimal' | 'text' | 'datetime';
export type CellValue = string | number | null | undefined;

export interface SheetColumn {
  header: string;
  format?: CellFormat;
  width?: number;
}

export interface SheetTable {
  // A heading above the table, when a sheet holds several.
  title?: string;
  columns: SheetColumn[];
  rows: CellValue[][];
  // A bold closing row (sums), aligned to the columns.
  total?: CellValue[];
}

export interface SheetSpec {
  name: string;
  title: string;
  subtitle?: string;
  tables: SheetTable[];
}

const VN_OFFSET_MS = 7 * 3_600_000;
const NAVY = 'FF102A43';
const BAND = 'FFF5F7FA';
const LINE = 'FFD9E2EC';
const MUTED = 'FF627D98';
const GREEN = 'FF1F9D6B';

const FORMATS: Record<CellFormat, string | undefined> = {
  vnd: '#,##0 "₫";-#,##0 "₫";"–"',
  int: '#,##0;-#,##0;"–"',
  pct: '0.0"%"',
  decimal: '#,##0.0',
  text: undefined,
  datetime: 'dd/mm/yyyy hh:mm',
};

// Excel sheet names: at most 31 characters, none of : \ / ? * [ ].
const sheetName = (name: string) => name.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31);

export async function downloadWorkbook(fileName: string, sheets: SheetSpec[]) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  book.creator = 'Model Universe';
  book.created = new Date();
  for (const spec of sheets) {
    const widest = Math.max(1, ...spec.tables.map((table) => table.columns.length));
    const sheet = book.addWorksheet(sheetName(spec.name), {
      views: [{ showGridLines: false }],
      properties: { defaultRowHeight: 20 },
    });
    const title = sheet.addRow([spec.title]);
    title.height = 30;
    title.getCell(1).font = { name: 'Calibri', size: 16, bold: true, color: { argb: NAVY } };
    sheet.mergeCells(title.number, 1, title.number, widest);
    if (spec.subtitle) {
      const sub = sheet.addRow([spec.subtitle]);
      sub.getCell(1).font = { name: 'Calibri', size: 10, color: { argb: MUTED } };
      sheet.mergeCells(sub.number, 1, sub.number, widest);
    }
    const widths = Array<number>(widest).fill(10);
    let frozen = false;
    for (const table of spec.tables) {
      sheet.addRow([]);
      if (table.title) {
        const heading = sheet.addRow([table.title]);
        heading.getCell(1).font = { name: 'Calibri', size: 12, bold: true, color: { argb: GREEN } };
      }
      const header = sheet.addRow(table.columns.map((column) => column.header));
      header.height = 24;
      header.eachCell((cell) => {
        cell.font = { name: 'Calibri', bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
        cell.alignment = { vertical: 'middle', wrapText: true };
      });
      // One table per sheet: freeze its header and let the admin filter it.
      if (spec.tables.length === 1 && !frozen) {
        sheet.views = [{ state: 'frozen', ySplit: header.number, showGridLines: false }];
        sheet.autoFilter = {
          from: { row: header.number, column: 1 },
          to: { row: header.number, column: table.columns.length },
        };
        frozen = true;
      }
      const write = (values: CellValue[], index: number, bold = false) => {
        const row = sheet.addRow(
          values.map((value, column) => {
            if (value === null || value === undefined || value === '') return null;
            // Excel has no time zones: write the Vietnam wall-clock time (ExcelJS stores a Date's UTC fields).
            if (table.columns[column]?.format === 'datetime' && typeof value === 'string')
              return new Date(Date.parse(value) + VN_OFFSET_MS);
            return value;
          }),
        );
        table.columns.forEach((column, at) => {
          const cell = row.getCell(at + 1);
          const format = FORMATS[column.format ?? 'text'];
          if (format) cell.numFmt = format;
          cell.alignment = {
            vertical: 'middle',
            horizontal: column.format && column.format !== 'text' ? 'right' : 'left',
            wrapText: column.format === 'text' || !column.format,
          };
          cell.border = { bottom: { style: 'thin', color: { argb: LINE } } };
          if (bold) {
            cell.font = { name: 'Calibri', bold: true, color: { argb: NAVY } };
            cell.border = { top: { style: 'thin', color: { argb: NAVY } } };
          } else if (index % 2 === 1) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BAND } };
          }
        });
      };
      table.rows.forEach((values, index) => write(values, index));
      if (!table.rows.length) {
        const empty = sheet.addRow(['Không có số liệu trong kỳ']);
        empty.getCell(1).font = { name: 'Calibri', italic: true, color: { argb: MUTED } };
      }
      if (table.total) write(table.total, 0, true);
      table.columns.forEach((column, at) => {
        const longest = Math.max(
          column.header.length,
          ...table.rows.slice(0, 200).map((row) => String(row[at] ?? '').length + (column.format === 'vnd' ? 4 : 0)),
        );
        widths[at] = Math.max(widths[at], Math.min(column.width ?? longest + 2, 60));
      });
    }
    widths.forEach((width, at) => (sheet.getColumn(at + 1).width = width));
  }
  const buffer = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
