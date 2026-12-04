'use client';

import SelectField from '@/components/FormElements/SelectField';
import { receivingBanks } from '@/shared/banks';
import { useRef, useState } from 'react';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import { formatVND } from '@/shared/server/utils/utils';
import type { MoneyOperation } from '@/shared/types/money-operation';
const labels: Record<string, string> = {
  requested: 'Chờ duyệt',
  approved: 'Đã duyệt · chờ ngân hàng',
  completed: 'Ngân hàng đã xác nhận',
  rejected: 'Từ chối',
  reconciliation: 'Cần đối soát',
};
// What a refund list shows; a customer's order view carries only these fields.
type RefundRow = Pick<MoneyOperation, 'id' | 'amountVnd' | 'status' | 'createdAt' | 'providerReference'> & {
  details?: {
    source?: { bankName: string | null; maskedAccount: string };
    autoApproval?: unknown;
    payoutFailed?: boolean;
  };
};
export function RefundHistory({ operations = [] }: { operations?: RefundRow[] }) {
  return (
    <ul className="space-y-3">
      {operations.map((row) => (
        <li key={row.id} className="rounded-lg border border-slate-200 p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>Hoàn {formatVND(Number(row.amountVnd), 'vi')}</strong>
            <span>
              {row.details?.payoutFailed ? 'Chuyển tiền chưa thành công · shop xử lý lại' : labels[row.status]}
            </span>
          </div>
          <p className="mu-note">
            #{row.id} · {new Date(row.createdAt).toLocaleString('vi-VN')}
          </p>
          {row.details?.source && (
            <p>
              Về tài khoản đã thanh toán: {row.details.source.bankName || 'Ngân hàng'}{' '}
              {row.details.source.maskedAccount}
              {row.details.autoApproval ? ' · tự động trong hạn mức' : ''}
            </p>
          )}
          {row.providerReference && <p className="break-all">{row.providerReference}</p>}
        </li>
      ))}
    </ul>
  );
}
export default function RefundRequest({
  endpoint,
  maximum,
  onUpdated,
  extraData = {},
  fixedAmount = false,
}: {
  endpoint: string;
  maximum: number;
  onUpdated: () => void;
  extraData?: Record<string, unknown>;
  // The whole open amount must be refunded at once (an order's refund), so the amount is shown but not edited.
  fixedAmount?: boolean;
}) {
  const key = useRef<string | null>(null),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  if (maximum < 1) return null;
  return (
    <details className="rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold">Yêu cầu hoàn tiền</summary>
      <p className="mu-note mt-2">
        Yêu cầu được duyệt độc lập. Chỉ hoàn tất khi ngân hàng xác nhận chuyển đúng tài khoản; không tự khấu trừ hay
        tịch thu.
      </p>
      {done ? (
        <p role="status" className="mt-3 text-sm">
          Đã gửi yêu cầu. Theo dõi trạng thái trong sổ giao dịch.
        </p>
      ) : (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            key.current ||= crypto.randomUUID();
            setBusy(true);
            try {
              await Api.post(endpoint, {
                ...data,
                ...extraData,
                // payOS pays only digits: spaces, dots and dashes people type in an account number are dropped.
                accountNumber: String(data.accountNumber).replace(/[\s.-]/g, ''),
                amountVnd: Number(data.amountVnd),
                requestKey: key.current,
              });
              setDone(true);
              showToast.success('Đã gửi yêu cầu hoàn tiền. Shop sẽ duyệt và chuyển khoản về tài khoản bạn đã nhập.');
              onUpdated();
            } catch {
              /* The shared API displays the verified server error. */
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="mu-field">
            Số tiền (VND)
            <input
              name="amountVnd"
              type="number"
              min="1"
              max={maximum}
              step="1"
              required
              defaultValue={maximum}
              readOnly={fixedAmount}
            />
          </label>
          <SelectField
            label="Ngân hàng nhận"
            name="bankName"
            required
            options={receivingBanks}
            placeholder="Chọn ngân hàng nhận tiền"
          />
          <label className="mu-field">
            Số tài khoản
            <input
              name="accountNumber"
              required
              maxLength={64}
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9][0-9 .\-]{2,48}[0-9]"
              title="Chỉ gồm chữ số (4–34 số)"
            />
          </label>
          <label className="mu-field">
            Tên chủ tài khoản
            <input name="accountHolder" required maxLength={150} />
          </label>
          <label className="mu-field sm:col-span-2">
            Lý do / hồ sơ đối soát
            <textarea name="reason" required maxLength={1000} rows={2} />
          </label>
          <button className="mu-button sm:col-span-2" disabled={busy}>
            Gửi yêu cầu hoàn tiền
          </button>
        </form>
      )}
    </details>
  );
}
