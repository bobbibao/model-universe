import { Button, formatDateTime, formatVnd, FormPageSection, Image, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { ConfirmField, MoneyField, SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { focusWhenLost } from '../../../lib/focus/focus-management';
import { useWrite } from '../../../hooks/use-write';
import { REFERENCE_HINT, referenceError } from '../../orders/components/verified-money-form';
import type { ProductRow } from '../../products/utils/product';
import { ProductPicker } from '../../products/components/product-picker';
import { OUTCOME_LABELS, RESOLUTION_LABELS, type ReturnCase, type Terms } from '../utils/return';
import { fulfillOffer, type Offer, offerSupport } from '../utils/return-writes';

type Outcome = Terms['outcome'];
const DETAILS_MAX = 1000;
const OUTCOMES = (Object.keys(OUTCOME_LABELS) as Outcome[]).map((value) => ({ value, label: OUTCOME_LABELS[value] }));

interface IOfferProps {
  readonly value: ReturnCase;
  readonly onChanged: () => Promise<void>;
}

const TermsView = ({ terms, version }: { readonly terms: Terms; readonly version: number }) => {
  const { outcome, details, refundVnd, replacement } = terms;
  return (
    <div className="space-y-2 rounded-control bg-fill p-4 text-sm dark:bg-boxdark-2">
      <p className="text-muted dark:text-bodydark">Phương án {version}</p>
      <p className="font-semibold">
        {OUTCOME_LABELS[outcome]}
        {refundVnd > 0 ? ` · ${formatVnd(refundVnd)}` : ''}
      </p>
      <p className="wrap-anywhere whitespace-pre-line">{details}</p>
      {replacement ? (
        <div className="flex items-center gap-3">
          <Image
            src={replacement.imageUrl}
            alt=""
            fit="contain"
            className="size-full"
            containerClassName="size-14 shrink-0 rounded-control bg-surface"
          />
          <p className="min-w-0 wrap-anywhere">
            {replacement.name} × {replacement.quantity}
            <span className="block text-muted dark:text-bodydark">{replacement.sku}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
};

/** What the goods section proposed; the most the server takes comes with the case. */
const suggestedVnd = (outcome: Outcome, { lines, refundLimits }: ReturnCase): number | null => {
  if (outcome === 'full_refund') return refundLimits?.orderVnd ?? null;
  const [only] = lines;
  return lines.length === 1 ? (only?.refundAmountVnd ?? null) : null;
};

const OfferForm = ({ value, onChanged }: IOfferProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [details, setDetails] = useState('');
  const [refundVnd, setRefundVnd] = useState<number | null>(null);
  const [product, setProduct] = useState<ProductRow>();
  const [quantity, setQuantity] = useState('1');
  const [isChecked, setIsChecked] = useState(false);
  const isGoods = outcome === 'parts' || outcome === 'exchange';
  const isMoney = outcome === 'partial_refund' || outcome === 'full_refund' || outcome === 'compensation';
  const isValidQuantity = /^\d+$/.test(quantity.trim()) && Number(quantity) >= 1 && Number(quantity) <= 999;
  const { refundLimits, resolutionVersion } = value;
  const refundError =
    refundVnd === null || refundVnd <= 0
      ? 'Nhập số tiền hoàn.'
      : refundLimits && refundVnd > refundLimits.orderVnd
        ? `Không vượt quá ${formatVnd(refundLimits.orderVnd)}.`
        : undefined;

  const offerOf = (): Offer | null => {
    const terms = { expectedVersion: resolutionVersion, details: details.trim() };
    if (!terms.details) return null;
    if (outcome === 'repair') return { ...terms, outcome };
    if (isGoods && product && isValidQuantity)
      return { ...terms, outcome, productId: product.id, quantity: Math.trunc(Number(quantity)) };
    if (isMoney && refundVnd !== null && !refundError) return { ...terms, outcome, refundVnd };
    return null;
  };

  const send = async (): Promise<void> => {
    setIsChecked(true);
    const offer = offerOf();
    if (!offer) {
      focusFirstError(form);
      return;
    }
    await write(async () => {
      await offerSupport(value.id, offer);
      await onChanged();
      notify({ tone: 'success', title: 'Đã gửi phương án cho khách.' });
    });
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <SelectField
        label="Phương án xử lý"
        isRequired
        placeholder="Chọn phương án"
        options={OUTCOMES}
        value={outcome}
        error={isChecked && !outcome ? 'Chọn phương án.' : undefined}
        onValueChange={(next) => {
          setOutcome(next);
          if (next) setRefundVnd(suggestedVnd(next, value));
        }}
      />
      <TextAreaField
        label="Nội dung gửi khách"
        isRequired
        rows={3}
        maxLength={DETAILS_MAX}
        value={details}
        error={isChecked && !details.trim() ? 'Ghi nội dung phương án.' : undefined}
        onValueChange={setDetails}
      />
      {isMoney ? (
        <MoneyField
          label="Số tiền hoàn"
          hint={
            refundLimits ? `Tối đa ${formatVnd(refundLimits.orderVnd)}, là số khách đã trả cho hàng hóa.` : undefined
          }
          isRequired
          valueVnd={refundVnd}
          error={isChecked ? refundError : undefined}
          onValueVndChange={setRefundVnd}
        />
      ) : null}
      {isGoods ? (
        <>
          <ProductPicker
            label="Tìm mô hình hoặc phụ kiện thay thế"
            error={isChecked && !product ? 'Chọn hàng thay thế.' : undefined}
            onPick={setProduct}
          />
          {product ? (
            <p className="text-sm font-medium wrap-anywhere">
              Đã chọn: {product.name} ({product.sku}), còn {product.stock}
            </p>
          ) : null}
          <TextField
            label="Số lượng"
            isRequired
            type="number"
            min={1}
            max={999}
            step={1}
            value={quantity}
            error={isChecked && !isValidQuantity ? 'Nhập số lượng từ 1 đến 999.' : undefined}
            onValueChange={setQuantity}
          />
        </>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Gửi phương án
      </Button>
    </form>
  );
};

/** The shop did what the customer agreed to. */
const FulfillmentForm = ({ value, terms, onChanged }: IOfferProps & { readonly terms: Terms }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const form = useRef<HTMLFormElement>(null);
  const [reference, setReference] = useState('');
  const [details, setDetails] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const isMoney = terms.refundVnd > 0;
  const errors = { reference: referenceError(reference), details: details.trim() ? undefined : 'Ghi việc đã làm.' };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (errors.reference || errors.details || !isVerified) {
      focusFirstError(form);
      return;
    }
    await write(async () => {
      await fulfillOffer(value.id, {
        expectedVersion: value.resolutionVersion,
        externalReference: reference.trim(),
        details: details.trim(),
        isMoneyVerified: isMoney,
        isHandoverVerified: !isMoney,
      });
      await onChanged();
      notify({ tone: 'success', title: 'Đã hoàn tất yêu cầu.' });
    });
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        label={isMoney ? 'Mã giao dịch ngân hàng' : 'Mã bàn giao'}
        hint={REFERENCE_HINT}
        isRequired
        autoComplete="off"
        value={reference}
        error={isChecked ? errors.reference : undefined}
        onValueChange={setReference}
      />
      <TextAreaField
        label="Việc đã làm"
        isRequired
        rows={2}
        maxLength={DETAILS_MAX}
        value={details}
        error={isChecked ? errors.details : undefined}
        onValueChange={setDetails}
      />
      <ConfirmField
        label={
          isMoney
            ? `Tôi đã kiểm tra khách đã nhận đúng ${formatVnd(terms.refundVnd)}.`
            : 'Tôi đã kiểm tra việc sửa, đổi mô hình hoặc phụ kiện đã xong và bàn giao.'
        }
        isChecked={isVerified}
        hasError={isChecked && !isVerified}
        onChange={setIsVerified}
      />
      {problem ? <Alert>{problem}</Alert> : null}
      <Button type="submit" isLoading={isBusy}>
        Ghi nhận đã hoàn tất
      </Button>
    </form>
  );
};

const EVENT_LABELS = {
  confirmed: 'Shop xác nhận khiếu nại',
  evidence_requested: 'Shop hỏi thêm bằng chứng',
  evidence_added: 'Khách gửi thêm bằng chứng',
  offered: 'Đề xuất phương án',
  accepted: 'Khách đồng ý',
  rejected: 'Khách yêu cầu sửa phương án',
  resolved: 'Đã hoàn tất',
} as const;

/** What the shop and the customer did, the oldest first. */
export const CaseHistory = ({ events }: Pick<ReturnCase, 'events'>) =>
  events.length > 0 ? (
    <ul className="space-y-2 border-t border-ivory-line pt-4 text-sm dark:border-strokedark">
      {events.map(({ id, action, version, note, fulfillment, createdAt }) => (
        <li key={id} className="wrap-anywhere">
          <span className="font-medium">
            {EVENT_LABELS[action]}
            {version > 0 ? ` · phương án ${version}` : ''}
          </span>
          <span className="block text-muted dark:text-bodydark">
            {[formatDateTime(createdAt), note, fulfillment?.externalReference, fulfillment?.details]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  ) : null;

/** What the shop offers the customer, what they answered, and how it ended. */
export const OfferSection = ({ value, canManage, onChanged }: IOfferProps & { readonly canManage: boolean }) => {
  const section = useRef<HTMLElement>(null);
  const { status, resolutionStatus, resolutionTerms: terms, resolutionVersion, events } = value;
  const isOpen = status !== 'REJECTED' && resolutionStatus !== 'accepted' && resolutionStatus !== 'resolved';

  const handleChanged = async (): Promise<void> => {
    await onChanged();
    focusWhenLost(section);
  };

  return (
    <FormPageSection
      ref={section}
      title="Phương án xử lý"
      description={status === 'REJECTED' ? 'Yêu cầu đã bị từ chối.' : RESOLUTION_LABELS[resolutionStatus ?? 'pending']}
    >
      {terms ? <TermsView terms={terms} version={resolutionVersion} /> : null}
      {canManage && isOpen ? (
        <details className="text-sm" open={resolutionStatus !== 'offered'}>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            {terms ? 'Gửi phương án khác' : 'Đề xuất phương án'}
          </summary>
          <OfferForm key={resolutionVersion} value={value} onChanged={handleChanged} />
        </details>
      ) : null}
      {canManage && resolutionStatus === 'accepted' && terms ? (
        <FulfillmentForm value={value} terms={terms} onChanged={handleChanged} />
      ) : null}
      <CaseHistory events={events} />
    </FormPageSection>
  );
};
