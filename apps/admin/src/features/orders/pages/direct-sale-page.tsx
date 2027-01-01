import { Button, formatVnd, FormPage, FormPageSection, Money, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, SelectField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { useWrite } from '../../../hooks/use-write';
import { EMPTY_SALE, type ISaleDraft, saleErrorsOf, type SaleItem, sellDirectly } from '../utils/direct-sale';
import { orderCode, orderPath } from '../utils/order';
import { SaleCustomerSection } from '../components/sale-customer-section';
import { type ISaleGoods, SaleGoodsSection } from '../components/sale-goods-section';
import { useSaleKey } from '../hooks/use-sale-key';
import { useSaleQuote } from '../hooks/use-sale-quote';
import { REFERENCE_HINT } from '../components/verified-money-form';

const REFERENCE_MAX = 128;
const PAID = [
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'BANK_TRANSFER', label: 'Chuyển khoản' },
] as const;
const ON_DELIVERY = { value: 'UNPAID', label: 'Chưa thu, thu khi giao' } as const;

/** After these the goods on the screen are no longer what the server sells. */
const STALE: ReadonlySet<string | undefined> = new Set(['PRICE_CHANGED', 'GOODS_NOT_AVAILABLE']);

export const loader = () => null;

export const Page = () => {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { write, isBusy, problem, clearProblem } = useWrite();
  const saleKey = useSaleKey();
  const fields = useRef<HTMLFieldSetElement>(null);
  const [draft, setDraft] = useState(EMPTY_SALE);
  const [goods, setGoods] = useState<readonly ISaleGoods[]>([]);
  const [isChecked, setIsChecked] = useState(false);
  const [refusal, setRefusal] = useState<string>();
  /** What somebody vouched for: this much money, received this way. */
  const [verified, setVerified] = useState<string>();
  const { question, release } = useUnsavedGuard(draft !== EMPTY_SALE || goods.length > 0);

  const items: SaleItem[] = goods.map(({ product, quantity }) => ({ productId: product.id, quantity }));
  const { quote, problem: quoteProblem, isAsking, askAgain } = useSaleQuote(items);
  const isSellable = quote !== undefined && !isAsking && quote.lines.every(({ status }) => status === 'OK');
  const totalVnd = isSellable ? quote.subtotalVnd : null;

  const isPaid = draft.payment !== 'UNPAID';
  const promise = `${draft.payment} ${String(totalVnd)}`;
  const isVerified = !isPaid || verified === promise;
  const errors = saleErrorsOf(draft);

  const change = (next: Partial<ISaleDraft>): void => {
    setDraft((current) => ({ ...current, ...next }));
  };

  const sell = async (): Promise<void> => {
    if (isBusy) return;
    setIsChecked(true);
    if (Object.keys(errors).length > 0 || totalVnd === null || !isVerified) {
      focusFirstError(fields);
      return;
    }
    setRefusal(undefined);
    const { reason } = await write(async () => {
      const orderId = await sellDirectly(draft, { requestKey: saleKey.key, items, expectedTotalVnd: totalVnd });
      saleKey.finish();
      release();
      await navigate(orderPath(orderId));
      notify({ tone: 'success', title: `Đã tạo đơn ${orderCode(orderId)}.` });
    });
    setRefusal(reason);
    if (STALE.has(reason)) askAgain();
  };

  const problemText = (() => {
    if (problem === undefined) return null;
    if (refusal === 'PRICE_CHANGED')
      return 'Giá vừa thay đổi nên chưa tạo đơn. Hãy báo tổng mới cho khách rồi xác nhận lại.';
    if (refusal !== 'REQUEST_KEY_REUSED') return problem;
    return (
      <>
        <p>Lần gửi trước đã tạo một đơn với nội dung khác. Hãy xem đơn mới nhất trước khi bán tiếp.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link to="/orders">Xem danh sách đơn</Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              saleKey.renew();
              clearProblem();
            }}
          >
            Đây là một đơn khác
          </Button>
        </div>
      </>
    );
  })();

  return (
    <>
      <FormPage
        title="Tạo đơn bán trực tiếp"
        subtitle="Bán tại cửa hàng hoặc cho khách đặt qua chat, điện thoại."
        contentClassName="space-y-4"
        isSubmitting={isBusy}
        onSubmit={(event) => {
          event.preventDefault();
          void sell();
        }}
        statusText={
          totalVnd === null ? (
            'Tổng thanh toán: –'
          ) : (
            <>
              Tổng thanh toán: <Money amountVnd={totalVnd} />
            </>
          )
        }
        footerActions={
          <>
            <Button asChild variant="ghost">
              <Link to="/orders">Thoát</Link>
            </Button>
            <Button type="submit" isLoading={isBusy} disabled={totalVnd === null}>
              {draft.fulfillment === 'HANDOVER' ? 'Thu tiền và hoàn tất bàn giao' : 'Tạo đơn giao hàng'}
            </Button>
          </>
        }
      >
        <fieldset
          ref={fields}
          disabled={isBusy}
          className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(20rem,1fr)] xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.9fr)]"
        >
          <SaleGoodsSection
            goods={goods}
            quote={quote}
            problem={isAsking ? undefined : quoteProblem}
            onAskAgain={askAgain}
            onChange={setGoods}
          />
          <SaleCustomerSection draft={draft} errors={isChecked ? errors : {}} onChange={change} />
          <FormPageSection
            title="Thanh toán"
            description="Theo giá bán hiện hành, chưa áp dụng mã ưu đãi, sửa giá hay phí giao hàng."
            className="p-4 sm:p-5 lg:col-span-2 xl:sticky xl:top-4 xl:col-span-1"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-1">
              <SelectField
                label="Tiền thực nhận"
                options={draft.fulfillment === 'HANDOVER' ? PAID : [...PAID, ON_DELIVERY]}
                value={draft.payment}
                onValueChange={(payment) => {
                  if (payment) change({ payment, externalReference: '' });
                }}
              />
              {isPaid ? (
                <TextField
                  label={draft.payment === 'CASH' ? 'Mã phiếu thu' : 'Mã giao dịch ngân hàng'}
                  hint={`${REFERENCE_HINT}. Không dùng lại mã của khoản thu khác.`}
                  isRequired
                  autoComplete="off"
                  maxLength={REFERENCE_MAX}
                  value={draft.externalReference}
                  error={isChecked ? errors.externalReference : undefined}
                  onValueChange={(externalReference) => {
                    change({ externalReference });
                  }}
                />
              ) : null}
            </div>
            {isPaid && totalVnd !== null ? (
              <ConfirmField
                label={`Tôi đã kiểm tra cửa hàng thực nhận đủ ${formatVnd(totalVnd)}.`}
                isChecked={isVerified}
                hasError={isChecked && !isVerified}
                onChange={(isNowVerified) => {
                  setVerified(isNowVerified ? promise : undefined);
                }}
              />
            ) : null}
          </FormPageSection>
        </fieldset>
        {problemText === null ? null : <Alert>{problemText}</Alert>}
      </FormPage>
      {question}
    </>
  );
};
