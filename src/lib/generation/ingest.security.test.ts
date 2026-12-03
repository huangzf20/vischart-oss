import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { ingestFiles } from './ingest';

describe('secure spreadsheet ingestion', () => {
  it('rejects legacy XLS files before parsing', async () => {
    await expect(
      ingestFiles([{ name: 'legacy.xls', buffer: Buffer.from('not an xls file') }]),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_FILE_TYPE' });
  });

  it('reads XLSX rows with their category/value relationship intact', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Revenue');
    sheet.addRow(['Region', 'Revenue']);
    sheet.addRow(['East', 120]);
    sheet.addRow(['West', 80]);
    const bytes = await workbook.xlsx.writeBuffer();

    const result = await ingestFiles([
      { name: 'revenue.xlsx', buffer: Buffer.from(bytes) },
    ]);

    expect(result.datasets[0]?.rows).toEqual([
      { Region: 'East', Revenue: 120 },
      { Region: 'West', Revenue: 80 },
    ]);
  });
});
