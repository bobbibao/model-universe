import { Button, formatVnd, FormPageSection, Skeleton, useToast } from '@mu/ui';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '../../components/alert';
import { bodyOf } from '../../lib/api-answer';
import { problemMessage } from '../../lib/api-problem';
import { shopApi } from '../../lib/shop-api';
import { useWrite } from '../../lib/use-write';
import { loadRefundPreview, OBSTACLE_LABELS, type RefundPreview } from './refund';
import { RefundRequestForm } from './refund-request-form';

interface IOrderRefundSectionProps {
  readonly orderId: number;
  /** What can still be asked back; refunds that are on their way are taken off. */
  readonly refundableVnd: number;
  /** Only an admin trusted with money sees where the payment came from and what is owed. */
  readonly canManage: boolean;
  readonly onRequested: () => Promise<void>;
}

const LIMIT_TEXT = 'Tài khoản lấy từ dữ liệu có chữ ký của payOS, không ai sửa được.';

/** The money of a cancelled order: back to the account that paid, or to one the customer names. */
export const OrderRefundSection = ({ orderId, refundableVnd, canManage, onRequested }: IOrderRefundSectionProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [preview, setPreview] = useState<RefundPreview>();
  const [loadProblem, setLoadProblem] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    if (!canManage) return;
    try {
      setPreview(await loadRefundPreview(orderId));
      setLoadProblem(undefined);
    } catch (error) {
      setLoadProblem(problemMessage(error));
    }
  }, [canManage, orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const refund = async (): Promise<void> => {
    await write(async () => {
      const { status } = bodyOf(
        await shopApi.POST('/api/v1/admin/orders/{orderId}/refund-to-source', {
          params: { path: { orderId } },
          headers: headersFor({ orderId, preview }),
        }),
      );
      await load();
      notify({
        tone: 'success',
        title: status === 'requested' ? 'Đã lập yêu cầu, chờ người khác duyệt.' : 'Đã duyệt, đang chuyển tiền.',
      });
    });
  };

  const obstacle = preview?.obstacle ?? null;
  const isSettled =
    obstacle === 'nothing_owed' || obstacle === 'existing_refund' || (!canManage && refundableVnd === 0);

  return (
    <FormPageSection title="Hoàn tiền cho khách">
      {canManage && !preview && !loadProblem ? <Skeleton className="h-24 rounded-control" /> : null}
      {loadProblem ? <Alert>{loadProblem}</Alert> : null}
      {preview && obstacle === null ? (
        <div className="space-y-3 text-sm">
          <p>
            Hoàn <strong className="tabular-nums">{formatVnd(preview.amountVnd)}</strong> về tài khoản đã thanh toán:{' '}
            {[preview.account?.bankName, preview.account?.maskedAccount, preview.account?.accountName]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="text-muted dark:text-bodydark">
            {preview.isAutomatic
              ? 'Trong hạn mức tự động nên tiền được gửi ngay qua payOS, không cần người duyệt.'
              : 'Khoản này cần người khác duyệt trước khi chuyển tiền.'}{' '}
            {LIMIT_TEXT}
          </p>
          {problem ? <Alert>{problem}</Alert> : null}
          <Button className="w-full" isLoading={isBusy} onClick={() => void refund()}>
            {preview.isAutomatic ? 'Hoàn ngay về tài khoản này' : 'Lập yêu cầu hoàn về tài khoản này'}
          </Button>
        </div>
      ) : null}
      {!canManage && refundableVnd === 0 ? <Alert tone="info">{OBSTACLE_LABELS.nothing_owed}</Alert> : null}
      {obstacle ? <Alert tone="info">{OBSTACLE_LABELS[obstacle]}</Alert> : null}
      {isSettled || (canManage && !preview) ? null : (
        <details className="border-t border-ivory-line text-sm dark:border-strokedark" open={obstacle !== null}>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Hoàn về tài khoản khác</summary>
          <RefundRequestForm
            key={preview?.amountVnd}
            orderId={orderId}
            amountVnd={preview?.amountVnd ?? refundableVnd}
            onRequested={async () => {
              await Promise.all([load(), onRequested()]);
            }}
          />
        </details>
      )}
      {canManage ? (
        <Link to="/finance/refunds" className="inline-flex min-h-11 items-center text-sm font-medium underline">
          Mở danh sách hoàn tiền
        </Link>
      ) : null}
    </FormPageSection>
  );
};
