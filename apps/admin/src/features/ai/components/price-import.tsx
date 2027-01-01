import { Button, Modal, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { bodyOf } from '../../../lib/api/api-answer';
import { ApiProblem } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { MAX_LENGTHS } from '../utils/market';

const PATH = '/api/v1/admin/market/prices';
const MAX_SHOWN = 20;

const COLUMNS: Readonly<Record<string, string>> = {
  competitor: 'chưa có đối thủ này, hãy thêm đối thủ trước rồi nhập lại',
  sku: 'không có sản phẩm mang mã này, hoặc thiếu cả mã sản phẩm lẫn đường dẫn',
  url: `đường dẫn cần bắt đầu bằng http:// hoặc https:// và dài tối đa ${MAX_LENGTHS.address} ký tự`,
  title: 'hãy nhập tên sản phẩm hợp lệ',
  price_vnd: 'giá phải là số nguyên từ 1 đến 1.000.000.000 đồng',
  observed_at: 'ngày phải viết theo dạng 2026-09-30',
  observedAt: 'ngày ở trong tương lai, hãy chọn hôm nay hoặc ngày trước đó',
};

/** `12.price_vnd` names a row, as a spreadsheet counts it, and a column. */
const rowProblem = (path: string): string => {
  const [row = '', column = ''] = path.split('.');
  return `Dòng ${row}: ${COLUMNS[column] ?? column}`;
};

/** Many prices at once, in a file that follows the template: all of them, or none. */
export const PriceImport = ({ onImported }: { readonly onImported?: () => Promise<void> }) => {
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<readonly string[]>([]);

  const importFile = async (file: File): Promise<void> => {
    setRows([]);
    await write(async () => {
      const body = { csv: await file.text() };
      try {
        const { imported } = bodyOf(await shopApi.POST(`${PATH}/import`, { headers: headersFor(body), body }));
        notify({ tone: 'success', title: `Đã nhập ${imported} giá.` });
      } catch (error) {
        if (error instanceof ApiProblem && error.reason === 'PRICE_FILE_INVALID')
          setRows([...new Set(error.paths.map(rowProblem))]);
        throw error;
      }
      await (onImported ? onImported() : revalidate());
    });
  };

  return (
    <>
      <a
        href={`${PATH}/template`}
        className="inline-flex min-h-9 items-center px-1 text-sm font-medium whitespace-nowrap hover:underline max-sm:min-h-11"
      >
        Tải tệp mẫu
      </a>
      <Button size="sm" variant="secondary" isLoading={isBusy} onClick={() => input.current?.click()}>
        Nhập từ tệp CSV
      </Button>
      <input
        ref={input}
        hidden
        type="file"
        accept=".csv,text/csv"
        aria-label="Tệp CSV giá đối thủ"
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          // The same file can be chosen again after it was corrected.
          event.target.value = '';
          if (file) void importFile(file);
        }}
      />
      <Modal isOpen={Boolean(problem)} onOpenChange={clearProblem} title="Chưa nhập được tệp">
        <Alert>
          {problem}
          {rows.length > 0 ? (
            <ul className="mt-2 list-disc pl-5">
              {rows.slice(0, MAX_SHOWN).map((row) => (
                <li key={row}>{row}</li>
              ))}
              {rows.length > MAX_SHOWN ? <li>và {rows.length - MAX_SHOWN} lỗi khác</li> : null}
            </ul>
          ) : null}
        </Alert>
      </Modal>
    </>
  );
};
