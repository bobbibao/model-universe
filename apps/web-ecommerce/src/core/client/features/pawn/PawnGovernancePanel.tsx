'use client';
import DateTimeInput from '@/components/DateTimeInput';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import type { PawnContract } from '@/shared/types/pawn';
import EvidenceUploader, { type UploadedEvidence } from '../buyback/EvidenceUploader';
import RefundRequest, { RefundHistory } from '../finance/RefundRequest';
import { formatVND } from '@/shared/server/utils/utils';
import { localInstant } from '@/components/DateTimeInput/date-values';
const titles: Record<string, string> = {
  verify_documents: 'Kiểm tra giấy tờ & quyền sở hữu',
  record_notice: 'Ghi nhận thông báo hợp lệ',
  compliance_disposal: 'Compliance duyệt xử lý',
  finance_disposal: 'Finance duyệt đối soát',
  title_transfer: 'Xác nhận chuyển quyền sở hữu',
  mark_dispute: 'Ghi nhận tranh chấp',
  resolve_dispute: 'Giải quyết tranh chấp',
};
export default function PawnGovernancePanel({
  row,
  admin,
  onUpdated,
}: {
  row: PawnContract;
  admin: boolean;
  onUpdated: () => void;
}) {
  const g = useTranslations('pawn.governance'),
    locale = useLocale();
  const money = (v = 0) => formatVND(v, locale);
  const [action, setAction] = useState(
      !row.disbursedAt
        ? 'verify_documents'
        : row.status === 'OVERDUE_REVIEW'
          ? 'record_notice'
          : row.status === 'disposed'
            ? 'title_transfer'
            : 'mark_dispute',
    ),
    [files, setFiles] = useState<UploadedEvidence[]>([]),
    [busy, setBusy] = useState(false);
  const root = admin ? '/admin/pawn' : '/pawn',
    legal = row.terms?.policy.legalMode === 'approved',
    open = ['active', 'DUE_GRACE', 'OVERDUE_REVIEW'].includes(row.status);
  const post = async (endpoint: string, data: Record<string, unknown>) => {
    setBusy(true);
    try {
      await Api.post(`${root}/${row.id}/${endpoint}`, { ...data, expectedVersion: row.version });
      showToast.success(g('saved'));
      setFiles([]);
      onUpdated();
    } catch {
      /* The shared API displays the verified server error. */
    } finally {
      setBusy(false);
    }
  };
  const needsFiles = ['verify_documents', 'record_notice', 'title_transfer', 'resolve_dispute'].includes(action);
  const choices = [
    !row.disbursedAt && 'verify_documents',
    row.status === 'OVERDUE_REVIEW' && 'record_notice',
    row.status === 'OVERDUE_REVIEW' && 'compliance_disposal',
    row.status === 'OVERDUE_REVIEW' && 'finance_disposal',
    row.status === 'disposed' && 'title_transfer',
    'mark_dispute',
    row.governance?.disputed && 'resolve_dispute',
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-4">
      <div
        role="status"
        className={`rounded-xl border p-4 text-sm ${legal ? 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100' : 'border-amber-200 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'}`}
      >
        <strong>
          {!admin
            ? !row.terms
              ? g('awaitingTerms')
              : legal || row.disbursedAt
                ? g('termsTitle')
                : g('notDisbursable')
            : legal
              ? row.terms?.policy.approvalType?.startsWith('owner_')
                ? 'Cầm cố thực tế · chính sách vận hành chủ shop đã duyệt'
                : 'Hồ sơ áp dụng chính sách đã ghi nhận phê duyệt'
              : row.disbursedAt
                ? 'Đã giải ngân theo điều khoản khách đã chấp nhận'
                : 'Hồ sơ chưa đủ điều kiện giải ngân'}
        </strong>
        <p className="mt-1">
          {admin && 'C50 = 50% giá S đúng SKU đã duyệt. '}
          {!admin && !row.terms
            ? g('awaitingTermsBody')
            : row.terms?.policy.dailyRateBasisPoints === 0
              ? g('zeroRate')
              : row.terms?.policy.calculation === 'compound_0_3_v2'
                ? g('compound')
                : g('asAccepted')}
          {admin && ' Kiểm giấy tờ và quyền sở hữu trước khi quyết định.'}
        </p>
        {row.governance?.disputed && <p className="mt-2 font-bold text-red-700">{g('disputed')}</p>}
      </div>
      {row.disbursedAt && (
        // A returned or disposed contract owes nothing, so its principal and interest lines are left out.
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4 text-sm">
          {[
            [g('principalLeft'), row.estimate.principalOutstandingVnd ?? row.terms?.principalVnd],
            [g('interestLeft'), row.estimate.interestOutstandingVnd ?? row.estimate.interestVnd],
            [g(admin ? 'creditLeft' : 'customerCreditLeft'), row.estimate.availableCreditVnd],
            [g(admin ? 'surplusCredit' : 'customerSurplus'), row.estimate.surplusCreditVnd],
          ]
            // Customers see a prepaid line only when they have prepaid, and the surplus only once the contract is paid off.
            .filter(([, value], index) =>
              index < 2 ? open : admin || (Number(value || 0) > 0 && (index === 2 || Boolean(row.paidAt))),
            )
            .map(([label, value]) => (
              <div key={String(label)}>
                <dt className="mu-note">{label}</dt>
                <dd className="mt-1 font-bold">{money(Number(value || 0))}</dd>
              </div>
            ))}
        </dl>
      )}
      {row.extensionRequest && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-sm">
          <h3 className="font-bold">{g('extensionTitle')}</h3>
          <p>
            {g(admin ? 'creditDue' : 'customerCreditDue')} <b>{money(row.extensionRequest.creditDueVnd)}</b>
          </p>
          {admin && (row.extensionRequest.creditDueVnd || 0) > 0 && (
            <p>
              {g('adminCreditReceived', {
                received: money(row.extensionRequest.creditReceivedVnd || 0),
                due: money(row.extensionRequest.creditDueVnd),
              })}
            </p>
          )}
          {!admin &&
            (row.extensionRequest.creditReceivedVnd || 0) >= (row.extensionRequest.creditDueVnd || 0) &&
            (row.extensionRequest.creditDueVnd || 0) > 0 && (
              <p>{g('creditReceived', { amount: money(row.extensionRequest.creditReceivedVnd) })}</p>
            )}
          {!admin && (row.extensionRequest.creditReceivedVnd || 0) < (row.extensionRequest.creditDueVnd || 0) && (
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
              <p>
                {g('customerPay', {
                  amount: money(row.extensionRequest.creditDueVnd),
                  memo: `CC${row.id} GIA HAN`,
                })}
              </p>
              <p className="mt-1">
                {row.redeemTransfer?.account
                  ? `${row.redeemTransfer.account.bankName} · ${row.redeemTransfer.account.accountNumber} · ${row.redeemTransfer.account.accountHolder}`
                  : g('customerAccountPending')}
              </p>
            </div>
          )}
          <p>
            {g('projected')} <b>{money(row.extensionRequest.projectedDebtVnd)}</b> / {g('ceiling')}{' '}
            <b>{money(row.extensionRequest.ceilingVnd)}</b>
          </p>
          {admin && <p className="mu-note">{g('creditNote')}</p>}
          {admin && (row.extensionRequest.creditDueVnd || 0) > 0 && (
            <p className="mu-note">{g('adminMemo', { memo: `CC${row.id} GIA HAN` })}</p>
          )}
          {admin &&
            legal &&
            ['active', 'DUE_GRACE'].includes(row.status) &&
            (row.extensionRequest.creditReceivedVnd || 0) < (row.extensionRequest.creditDueVnd || 0) && (
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void post('extension-credit', {
                    ...Object.fromEntries(f),
                    amountVnd: Number(f.get('amountVnd')),
                    moneyVerified: f.has('moneyVerified'),
                  });
                }}
              >
                <label className="mu-field">
                  Credit đã thực nhận (VND)
                  <input
                    name="amountVnd"
                    type="number" inputMode="numeric"
                    step="1"
                    min="1"
                    max={row.extensionRequest.creditDueVnd}
                    required
                  />
                </label>
                <label className="mu-field">
                  Mã giao dịch ngân hàng
                  <input name="externalReference" minLength={8} maxLength={128} required />
                </label>
                <label className="mu-field">
                  Căn cứ đối chiếu
                  <input name="details" required maxLength={1000} />
                </label>
                <label className="flex gap-2">
                  <input name="moneyVerified" type="checkbox" required />
                  Đã kiểm tra giao dịch hoàn tất
                </label>
                <button className="mu-button" disabled={busy}>
                  Ghi credit đã nhận
                </button>
              </form>
            )}
        </div>
      )}
      <RefundHistory operations={row.operations} />
      <RefundRequest
        key={`credit-${row.id}`}
        endpoint={`${root}/${row.id}/credit-refund-request`}
        maximum={
          row.paidAt
            ? Math.max(
                0,
                (row.estimate.surplusCreditVnd || 0) -
                  (row.operations || [])
                    .filter((op) => ['requested', 'approved'].includes(op.status))
                    .reduce((s, op) => s + Number(op.amountVnd), 0),
              )
            : 0
        }
        onUpdated={onUpdated}
      />
      {admin ? (
        <details className="rounded-xl border border-slate-200 p-4">
          <summary className="cursor-pointer font-semibold">Kiểm soát giấy tờ, tranh chấp & tài sản</summary>
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const data: Record<string, unknown> = {
                ...Object.fromEntries(f),
                action,
                evidenceIds: files.map((file) => file.id),
              };
              for (const key of [
                'identityVerified',
                'ownershipVerified',
                'noticeValidityVerified',
                'ownershipTransferVerified',
              ])
                data[key] = f.has(key);
              // Notice times are entered in the admin's own time; send them as instants, not bare clock times.
              for (const key of ['servedAt', 'eligibleAt']) {
                const value = f.get(key);
                if (typeof value !== 'string' || !value) continue;
                const [day, time] = value.split('T');
                data[key] = localInstant(day, time) || value;
              }
              void post('actions', data);
            }}
          >
            <label className="mu-field">
              Thao tác
              <select
                value={action}
                onChange={(e) => {
                  setAction(e.target.value);
                  setFiles([]);
                }}
              >
                {choices.map((a) => (
                  <option key={a} value={a}>
                    {titles[a]}
                  </option>
                ))}
              </select>
            </label>
            {action === 'verify_documents' && (
              <>
                {['identityVerified', 'ownershipVerified'].map((name, i) => (
                  <label key={name} className="flex gap-2 text-sm">
                    <input type="checkbox" name={name} required />
                    {i ? 'Đã xác minh chủ sở hữu và quyền định đoạt' : 'Đã đối chiếu giấy tờ và danh tính'}
                  </label>
                ))}
              </>
            )}
            {action === 'record_notice' && (
              <>
                <label className="mu-field">
                  Thời điểm thông báo đã được tống đạt
                  <DateTimeInput name="servedAt" type="datetime-local" required />
                </label>
                <label className="mu-field">
                  Sớm nhất được xử lý theo căn cứ pháp lý
                  <DateTimeInput name="eligibleAt" type="datetime-local" required />
                </label>
                <label className="flex gap-2 text-sm">
                  <input name="noticeValidityVerified" type="checkbox" required />
                  Đã xác minh tính hợp lệ và thời hạn thông báo
                </label>
              </>
            )}
            {action === 'title_transfer' && (
              <label className="flex gap-2 text-sm">
                <input name="ownershipTransferVerified" type="checkbox" required />
                Đã hoàn tất chuyển quyền sở hữu có căn cứ
              </label>
            )}
            {needsFiles && (
              <EvidenceUploader
                minimumPhotos={1}
                title="Giấy tờ và bằng chứng riêng tư"
                hint="Ít nhất một ảnh bằng chứng cho thao tác này. Chỉ người có quyền mới được xem hồ sơ."
                purpose="pawn"
                files={files}
                onFiles={setFiles}
                onBusy={setBusy}
              />
            )}
            <label className="mu-field">
              Căn cứ / nội dung kiểm tra
              <textarea name="details" required rows={2} maxLength={1000} />
            </label>
            <p className="mu-note">
              Compliance và Finance phải duyệt độc lập, sau thông báo hợp lệ. Quá hạn không tự phạt hay thanh lý.
            </p>
            <button className="mu-button" disabled={busy || !choices.includes(action) || (needsFiles && !files.length)}>
              Lưu hồ sơ kiểm soát
            </button>
          </form>
        </details>
      ) : (
        <details className="rounded-xl border border-slate-200 p-4">
          <summary className="cursor-pointer font-semibold">{g('supportTitle')}</summary>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void post('actions', { action: 'raise_dispute', details: new FormData(e.currentTarget).get('details') });
            }}
          >
            <label className="mu-field">
              {g('supportDetails')}
              <textarea name="details" required maxLength={1000} />
            </label>
            <button className="mu-button" disabled={busy}>
              {g('supportSubmit')}
            </button>
          </form>
        </details>
      )}
    </div>
  );
}
