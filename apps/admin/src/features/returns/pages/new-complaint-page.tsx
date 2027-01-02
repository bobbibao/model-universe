import { Button, formatDateTime, FormField, FormPage, FormPageSection, useToast } from '@mu/ui';
import { type SyntheticEvent, useRef, useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigate } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { useWrite } from '../../../hooks/use-write';
import { problemMessage } from '../../../lib/api/api-problem';
import { EVIDENCE_ACCEPT, isEvidenceFile, uploadPrivateEvidence } from '../../../lib/api/private-upload';
import { recordId } from '../../../lib/api/record-id';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { loadOrder, type Order, orderCode, orderPath } from '../../orders/utils/order';
import { REASON_LABELS, type ReturnLine } from '../utils/return';
import { type NewComplaint, openComplaint } from '../utils/return-writes';

const NOTE_MAX = 1000;
const MAX_FILES = 12;
type Reason = ReturnLine['reason'];
const REASONS = (Object.keys(REASON_LABELS) as Reason[]).map((value) => ({ value, label: REASON_LABELS[value] }));

export const loader = async ({ request }: LoaderFunctionArgs): Promise<Order | null> => {
  const id = new URL(request.url).searchParams.get('order');
  return id === null ? null : loadOrder(recordId(id));
};

/** `MU120` or `120`. */
const orderIdOf = (text: string): string | undefined => /^(?:MU)?\s*#?\s*([1-9]\d{0,8})$/i.exec(text.trim())?.[1];

const FindOrder = () => {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const id = orderIdOf(text);
  return (
    <FormPageSection title="Đơn khách khiếu nại">
      <form
        noValidate
        className="flex flex-col items-start gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setIsChecked(true);
          if (id) void navigate(`/returns/new?order=${id}`);
        }}
      >
        <TextField
          label="Mã đơn"
          isRequired
          autoComplete="off"
          placeholder="MU120"
          value={text}
          error={isChecked && !id ? 'Nhập mã đơn, như MU120.' : undefined}
          onValueChange={setText}
        />
        <Button type="submit">Tìm đơn</Button>
      </form>
    </FormPageSection>
  );
};

interface IWanted {
  readonly quantity: number;
  readonly reason: Reason | '';
}
const NOT_WANTED: IWanted = { quantity: 0, reason: '' };

const Complaint = ({ order }: { readonly order: Order }) => {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [wanted, setWanted] = useState<Readonly<Record<number, IWanted>>>({});
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<readonly { readonly id: number; readonly name: string }[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [fileProblem, setFileProblem] = useState<string>();
  const [isChecked, setIsChecked] = useState(false);
  const { question, release } = useUnsavedGuard(note !== '' || files.length > 0);

  const chosen = order.items.flatMap(({ id }) => {
    const { quantity, reason } = wanted[id] ?? NOT_WANTED;
    return quantity > 0 ? [{ orderItemId: id, quantity, reason }] : [];
  });
  const lines: NewComplaint['lines'] = chosen.flatMap(({ reason, ...line }) => (reason ? [{ ...line, reason }] : []));
  const isComplete = lines.length > 0 && lines.length === chosen.length && note.trim() !== '';

  const addFiles = async (picked: readonly File[]): Promise<void> => {
    setFileProblem(undefined);
    if (picked.some((file) => !isEvidenceFile(file))) {
      setFileProblem('Chọn ảnh JPG, PNG, WebP hoặc video MP4, MOV, WebM.');
      return;
    }
    if (files.length + picked.length > MAX_FILES) {
      setFileProblem(`Tối đa ${MAX_FILES} tệp.`);
      return;
    }
    setIsUploading(true);
    try {
      for (const file of picked) {
        const id = await uploadPrivateEvidence(file, 'return');
        setFiles((current) => [...current, { id, name: file.name }]);
      }
    } catch (error) {
      setFileProblem(problemMessage(error));
    } finally {
      setIsUploading(false);
    }
  };

  const send = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (isUploading) return;
    setIsChecked(true);
    if (!isComplete) {
      focusFirstError(form);
      return;
    }
    await write(async () => {
      const evidenceIds = files.map(({ id }) => id);
      const id = await openComplaint({ orderId: order.id, lines, note: note.trim(), evidenceIds });
      release();
      notify({ tone: 'success', title: `Đã mở khiếu nại KN${id} và báo cho khách.` });
      await navigate(`/returns/${id}`);
    });
  };

  return (
    <form ref={form} noValidate className="flex flex-col gap-6" onSubmit={(event) => void send(event)}>
      <FormPageSection
        title={`Hàng trong đơn ${orderCode(order.id)}`}
        description={order.deliveredAt ? `Giao lúc ${formatDateTime(order.deliveredAt)}` : undefined}
      >
        {order.items.map(({ id, productName, quantity: bought }) => {
          const { quantity, reason } = wanted[id] ?? NOT_WANTED;
          const change = (values: Partial<IWanted>): void => {
            setWanted((current) => ({ ...current, [id]: { ...(current[id] ?? NOT_WANTED), ...values } }));
          };
          return (
            <fieldset key={id} className="space-y-3 rounded-2xl bg-mist-veil p-4">
              <legend className="sr-only">{productName}</legend>
              <p className="text-sm font-medium wrap-anywhere">{productName}</p>
              <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <SelectField
                  label="Số lượng khiếu nại"
                  options={Array.from({ length: bought + 1 }, (_, count) => ({
                    value: String(count),
                    label: count === 0 ? 'Không khiếu nại' : String(count),
                  }))}
                  value={String(quantity)}
                  error={isChecked && chosen.length === 0 ? 'Chọn ít nhất một sản phẩm.' : undefined}
                  onValueChange={(next) => {
                    change({ quantity: Number(next) });
                  }}
                />
                <SelectField
                  label="Lý do"
                  isDisabled={quantity === 0}
                  placeholder="Chọn lý do"
                  options={REASONS}
                  value={reason}
                  error={isChecked && quantity > 0 && !reason ? 'Chọn lý do.' : undefined}
                  onValueChange={(next) => {
                    change({ reason: next });
                  }}
                />
              </div>
            </fieldset>
          );
        })}
      </FormPageSection>
      <FormPageSection title="Khách đã báo gì">
        <TextAreaField
          label="Nội dung khiếu nại"
          hint="Ghi cả nơi khách báo, như Zalo hoặc Messenger. Khách cũng đọc được."
          isRequired
          rows={4}
          maxLength={NOTE_MAX}
          value={note}
          error={isChecked && !note.trim() ? 'Ghi nội dung khách đã báo.' : undefined}
          onValueChange={setNote}
        />
        <FormField label="Ảnh và video khách gửi" hint="Không bắt buộc, tối đa 12 tệp." error={fileProblem}>
          {(attrs) => (
            <input
              {...attrs}
              type="file"
              multiple
              accept={EVIDENCE_ACCEPT}
              disabled={isUploading || isBusy || files.length >= MAX_FILES}
              className="block min-h-11 w-full min-w-0 text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-line-strong file:bg-fill file:px-4 file:font-medium dark:file:border-strokedark dark:file:bg-boxdark-2 dark:file:text-bodydark1"
              onChange={(event) => {
                const input = event.target;
                void addFiles([...(input.files ?? [])]).finally(() => {
                  input.value = '';
                });
              }}
            />
          )}
        </FormField>
        {files.length > 0 ? (
          <ul className="space-y-1 text-sm" aria-label="Tệp đã thêm">
            {files.map(({ id, name }) => (
              <li key={id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{name}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Bỏ ${name}`}
                  onClick={() => {
                    setFiles((current) => current.filter((file) => file.id !== id));
                  }}
                >
                  Bỏ
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </FormPageSection>
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" isLoading={isBusy} disabled={isUploading}>
          Mở và xác nhận khiếu nại
        </Button>
        <p className="text-sm text-muted dark:text-bodydark">
          Khách nhận mã khiếu nại ngay. Bước này chưa hứa khoản tiền nào.
        </p>
      </div>
      {question}
    </form>
  );
};

/** A complaint the customer brought by another way, such as Zalo after the time on the site. */
export const Page = () => {
  const order = useLoaderData<typeof loader>();
  return (
    <FormPage
      title="Mở khiếu nại giúp khách"
      subtitle="Dùng khi khách báo qua Zalo, Messenger hoặc điện thoại, kể cả sau 24 giờ."
      actions={
        <Button asChild variant="secondary">
          <Link to={order ? orderPath(order.id) : '/returns'}>{order ? 'Về đơn hàng' : 'Về danh sách'}</Link>
        </Button>
      }
    >
      {order === null ? <FindOrder /> : null}
      {order && order.status !== 'DELIVERED' ? (
        <Alert>Đơn {orderCode(order.id)} chưa giao xong nên chưa mở khiếu nại được.</Alert>
      ) : null}
      {order?.status === 'DELIVERED' && order.userId === null ? (
        <Alert>
          Đơn {orderCode(order.id)} không thuộc tài khoản nào, nên khách không nhận và trả lời phương án được.
        </Alert>
      ) : null}
      {order?.status === 'DELIVERED' && order.userId !== null ? <Complaint key={order.id} order={order} /> : null}
    </FormPage>
  );
};
