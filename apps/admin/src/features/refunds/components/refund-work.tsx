import { Button, formatVnd, type IToastInput, useToast } from '@mu/ui';
import { type ChangeEvent, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { bodyOf } from '../../../lib/api/api-answer';
import { isPicture, PICTURE_ACCEPT, uploadPrivatePicture } from '../../../lib/api/private-upload';
import { shopApi } from '../../../lib/api/shop-api';
import { useWrite } from '../../../hooks/use-write';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';
import type { IAdminSession } from '../../session/utils/session';
import type { Refund, RefundPage } from '../utils/refund';

const REASON_MAX = 1000;
const MAX_PHOTOS = 12;

interface IWorkProps {
  readonly refund: Refund;
  readonly onChanged: () => Promise<void>;
}

const Decision = ({ refund: { id, version }, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const container = useRef<HTMLDivElement>(null);
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [pending, setPending] = useState<'approve' | 'reject'>();

  const decide = async (isApproved: boolean): Promise<void> => {
    setIsChecked(true);
    if (!reason.trim()) {
      focusFirstError(container);
      return;
    }
    await write(async () => {
      setPending(isApproved ? 'approve' : 'reject');
      try {
        const body = { isApproved, reason: reason.trim(), expectedVersion: version };
        bodyOf(
          await shopApi.POST('/api/v1/admin/refunds/{refundId}/decision', {
            params: { path: { refundId: id } },
            headers: headersFor(body),
            body,
          }),
        );
        await onChanged();
        notify({
          tone: 'success',
          title: isApproved ? `Đã duyệt hồ sơ #${id}, chờ chuyển tiền.` : `Đã từ chối hồ sơ #${id}.`,
        });
      } finally {
        setPending(undefined);
      }
    });
  };

  return (
    <div ref={container} className="space-y-4 border-t border-ivory-line pt-4 dark:border-strokedark">
      <TextField
        label="Lý do quyết định"
        hint="Người duyệt phải khác người lập yêu cầu."
        isRequired
        maxLength={REASON_MAX}
        value={reason}
        error={isChecked && !reason.trim() ? 'Ghi lý do.' : undefined}
        onValueChange={setReason}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button isLoading={pending === 'approve'} disabled={isBusy} onClick={() => void decide(true)}>
          Duyệt, chờ chuyển tiền
        </Button>
        <Button
          variant="secondary"
          isLoading={pending === 'reject'}
          disabled={isBusy}
          onClick={() => void decide(false)}
        >
          Từ chối
        </Button>
      </div>
    </div>
  );
};

/** States that leave the refund open although the customer has no money yet. */
const PAYOUT_TROUBLE: Readonly<Record<string, string>> = {
  ON_HOLD: 'payOS đang tạm giữ lệnh chi, khách chưa nhận được tiền. Hãy xử lý trong payOS rồi kiểm tra lại.',
  REVERSED: 'Tiền đã bị trả về, khách chưa nhận được. Hãy đối soát trong payOS trước khi làm tiếp.',
};

/** What to announce once payOS answered. */
const payoutNews = ({ id, status, payout }: Refund): IToastInput => {
  if (status === 'rejected')
    return { tone: 'danger', title: `Lệnh chi payOS cho hồ sơ #${id} thất bại. Khách chưa được hoàn tiền.` };
  if (status === 'completed') return { tone: 'success', title: `Đã hoàn tiền cho hồ sơ #${id}.` };
  const trouble = payout && PAYOUT_TROUBLE[payout.state];
  if (trouble) return { tone: 'danger', title: `Hồ sơ #${id}: ${trouble}` };
  return { tone: 'info', title: `Lệnh chi cho hồ sơ #${id} đang chờ ngân hàng xác nhận.` };
};

const payoutText = ({ payout, isAutomatic, amountVnd }: Refund): string => {
  if (payout && !payout.providerId) return 'Hãy kiểm tra payOS trước khi gửi lại lệnh chi cùng mã.';
  if (payout) return PAYOUT_TROUBLE[payout.state] ?? 'payOS đã nhận lệnh chi. Đang chờ ngân hàng xác nhận.';
  return isAutomatic
    ? 'Hệ thống tự gửi lệnh chi trong vài phút. Chỉ gửi tay nếu khoản này đứng yên quá lâu.'
    : `Chuyển đúng ${formatVnd(amountVnd)} vào tài khoản ở trên.`;
};

const Payout = ({ refund, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem, clearProblem } = useWrite();
  const checking = useWrite();
  const [isVerified, setIsVerified] = useState(false);
  const { id, version, payout } = refund;
  // Once payOS named the transfer there is nothing left to send.
  const isSendable = !payout?.providerId;
  const isAnyBusy = isBusy || checking.isBusy;
  const shownProblem = problem ?? checking.problem;
  const params = { path: { refundId: id } };

  const send = async (): Promise<void> => {
    if (checking.isBusy) return;
    checking.clearProblem();
    await write(async () => {
      const body = { expectedVersion: version };
      const headers = headersFor(body);
      const answer = await shopApi.POST('/api/v1/admin/refunds/{refundId}/payout', { params, headers, body });
      // The refund was marked as sent before payOS answered: show that, and the button to check it.
      if (['PAYOUT_UNCONFIRMED', 'PAYOUT_MISMATCH'].includes(answer.error?.reason ?? '')) await onChanged();
      const answered = bodyOf(answer);
      await onChanged();
      notify(payoutNews(answered));
    });
  };
  const check = async (): Promise<void> => {
    if (isBusy) return;
    clearProblem();
    await checking.write(async () => {
      const answered = bodyOf(await shopApi.POST('/api/v1/admin/refunds/{refundId}/payout/check', { params }));
      await onChanged();
      notify(payoutNews(answered));
    });
  };

  return (
    <div className="space-y-4 border-t border-ivory-line pt-4 dark:border-strokedark">
      <p>{payoutText(refund)}</p>
      {isSendable ? (
        <ConfirmField
          label="Tôi đã đối chiếu ngân hàng, số tài khoản, người nhận và số tiền."
          isChecked={isVerified}
          onChange={setIsVerified}
        />
      ) : null}
      {shownProblem ? <Alert>{shownProblem}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        {isSendable ? (
          <Button disabled={!isVerified || isAnyBusy} isLoading={isBusy} onClick={() => void send()}>
            {payout ? 'Gửi lại cùng mã payOS' : 'Chuyển tiền qua payOS'}
          </Button>
        ) : null}
        {payout ? (
          <Button variant="secondary" disabled={isAnyBusy} isLoading={checking.isBusy} onClick={() => void check()}>
            Kiểm tra payOS
          </Button>
        ) : null}
      </div>
    </div>
  );
};

/** The owner paid it in the bank app; the photos of the transfer are the proof. */
const OwnerConfirmation = ({ refund: { id, amountVnd }, onChanged }: IWorkProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const uploadedPhotos = useRef<{ readonly files: readonly File[]; readonly ids: readonly number[] } | null>(null);
  const [reference, setReference] = useState('');
  const [photos, setPhotos] = useState<readonly File[]>([]);
  const [isVerified, setIsVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const errors = { reference: referenceError(reference), photos: photos.length === 0 };

  const choose = ({ target }: ChangeEvent<HTMLInputElement>): void => {
    uploadedPhotos.current = null;
    setPhotos([...(target.files ?? [])].filter(isPicture).slice(0, MAX_PHOTOS));
  };

  const confirm = async (): Promise<void> => {
    setIsChecked(true);
    if (errors.reference || errors.photos || !isVerified) {
      focusFirstError(form);
      return;
    }
    await write(async () => {
      const photoIds =
        uploadedPhotos.current?.files === photos
          ? [...uploadedPhotos.current.ids]
          : await Promise.all(photos.map((photo) => uploadPrivatePicture(photo, 'refund_transfer')));
      uploadedPhotos.current = { files: photos, ids: photoIds };
      const body = { externalReference: reference.trim(), photoIds };
      bodyOf(
        await shopApi.POST('/api/v1/admin/refunds/{refundId}/confirmation', {
          params: { path: { refundId: id } },
          headers: headersFor(body),
          body,
        }),
      );
      uploadedPhotos.current = null;
      await onChanged();
      notify({ tone: 'success', title: `Đã xác nhận hoàn ${formatVnd(amountVnd)}.` });
    });
  };

  return (
    <form
      ref={form}
      noValidate
      className="space-y-4 border-t border-ivory-line pt-4 dark:border-strokedark"
      onSubmit={(event) => {
        event.preventDefault();
        void confirm();
      }}
    >
      <TextField
        label="Mã giao dịch ngân hàng"
        hint={REFERENCE_HINT}
        isRequired
        autoComplete="off"
        value={reference}
        error={isChecked ? errors.reference : undefined}
        onValueChange={setReference}
      />
      <label className="block font-medium">
        Ảnh giao dịch
        <input
          type="file"
          accept={PICTURE_ACCEPT}
          multiple
          disabled={isBusy}
          aria-invalid={isChecked && errors.photos ? true : undefined}
          className="mt-1.5 block min-h-11 w-full min-w-0 font-normal file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-control file:border file:border-solid file:border-line-strong file:bg-fill file:px-4 file:font-medium dark:file:border-strokedark dark:file:bg-boxdark-2 dark:file:text-bodydark1"
          onChange={choose}
        />
      </label>
      {isChecked && errors.photos ? (
        <p role="alert" className="text-danger">
          Thêm ít nhất một ảnh giao dịch JPG, PNG hoặc WebP.
        </p>
      ) : null}
      <ConfirmField
        label={`Tôi đã chuyển đủ ${formatVnd(amountVnd)} vào tài khoản ở trên.`}
        isChecked={isVerified}
        hasError={isChecked && !isVerified}
        onChange={setIsVerified}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Xác nhận đã hoàn tiền
      </Button>
    </form>
  );
};

/** What can be done with a refund now, by whoever looks at it. */
export const RefundWork = ({ refund, page, ...work }: IWorkProps & { readonly page: RefundPage }) => {
  const { isOwner } = useOutletContext<IAdminSession>();
  const isOpen = refund.status === 'requested' || refund.status === 'approved';
  if (!isOpen) return null;
  return (
    <>
      {refund.status === 'requested' ? <Decision refund={refund} {...work} /> : null}
      {refund.status === 'approved' && page.isPayoutEnabled && !page.isManual ? (
        <Payout refund={refund} {...work} />
      ) : null}
      {page.isManual && isOwner ? <OwnerConfirmation refund={refund} {...work} /> : null}
      {page.isManual && !isOwner ? <Alert tone="info">Chủ cửa hàng chuyển tiền và xác nhận khoản này.</Alert> : null}
    </>
  );
};
