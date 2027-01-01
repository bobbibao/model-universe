import { Button, Checkbox, formatVnd, useToast } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField } from '../../../components/forms/fields';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { completeValues, WholeFields, type WholeValues } from '../../../components/forms/whole-fields';
import { useWrite } from '../../../hooks/use-write';
import { BOX_FIELDS, type BoxKey } from '../utils/box-fields';
import type { Parcel } from '../utils/delivery';
import { bookWaybill, type MeasuredPackage, quoteParcel } from '../utils/delivery-writes';

type Quotes = Awaited<ReturnType<typeof quoteParcel>>;

interface IMeasuredBookingProps {
  readonly orderId: number;
  readonly parcelIndex: number;
  /** As planned, when the order has a plan. */
  readonly parcel: Parcel | undefined;
  readonly onChanged: () => Promise<void>;
}

const boxOf = (parcel: Parcel | undefined): WholeValues<BoxKey> => {
  const [lengthCm = null, widthCm = null, heightCm = null] = parcel?.outerCm ?? [];
  return { weightGram: parcel?.actualWeightGram ?? null, lengthCm, widthCm, heightCm };
};

/** A waybill for a parcel as staff measured it, with the carrier they choose. */
export const MeasuredBooking = ({ orderId, parcelIndex, parcel, onChanged }: IMeasuredBookingProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const container = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState(() => boxOf(parcel));
  const [isFragile, setIsFragile] = useState(true);
  const [isChecked, setIsChecked] = useState(false);
  const [quotes, setQuotes] = useState<Quotes>();
  const [carrierId, setCarrierId] = useState('');
  const [pendingAction, setPendingAction] = useState<'compare' | 'book' | null>(null);

  const measured = (): MeasuredPackage | null => {
    setIsChecked(true);
    const sizes = completeValues(BOX_FIELDS, box);
    if (!sizes) {
      focusFirstError(container);
      return null;
    }
    return { ...sizes, fragile: isFragile };
  };

  const compare = async (): Promise<void> => {
    const measuredPackage = measured();
    if (!measuredPackage) return;
    setPendingAction('compare');
    try {
      await write(async () => {
        const found = await quoteParcel(orderId, { parcelIndex, package: measuredPackage });
        setQuotes(found);
        setCarrierId(String(found[0]?.carrierId ?? ''));
      });
    } finally {
      setPendingAction(null);
    }
  };

  const book = async (): Promise<void> => {
    const measuredPackage = measured();
    if (!measuredPackage) return;
    setPendingAction('book');
    try {
      const wish = { parcelIndex, package: measuredPackage, carrierId: carrierId ? Number(carrierId) : null };
      const { isDone } = await write(async () => {
        try {
          await bookWaybill(orderId, { ...wish, requestKey: headersFor(wish)['idempotency-key'] });
        } finally {
          // A carrier may have created the waybill without answering.
          await onChanged().catch(() => undefined);
        }
      });
      if (isDone) notify({ tone: 'success', title: 'Đã tạo vận đơn.' });
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div ref={container} className="space-y-4 text-sm">
      <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-4">
        <WholeFields
          fields={BOX_FIELDS}
          values={box}
          isChecked={isChecked}
          onChange={(key, value) => {
            setBox((current) => ({ ...current, [key]: value }));
            setQuotes(undefined);
          }}
        />
      </div>
      <Checkbox
        label="Hàng dễ vỡ"
        checked={isFragile}
        onCheckedChange={(checked) => {
          setIsFragile(checked === true);
          setQuotes(undefined);
        }}
      />
      {quotes ? (
        <p role="status" className="sr-only">
          {quotes.length === 0 ? 'Chưa có báo giá của hãng nào.' : `Đã tìm thấy ${quotes.length} báo giá vận chuyển.`}
        </p>
      ) : null}
      {quotes && quotes.length > 0 ? (
        <SelectField
          label="Đơn vị vận chuyển"
          options={quotes.map(({ carrierId: id, carrierName, feeVnd, estimatedDelivery }) => ({
            value: String(id),
            label: [carrierName, formatVnd(feeVnd), estimatedDelivery].filter(Boolean).join(' · '),
          }))}
          value={carrierId}
          onValueChange={setCarrierId}
        />
      ) : null}
      {quotes?.length === 0 ? (
        <Alert tone="info">Chưa có báo giá của hãng nào. Vận đơn dùng hãng và phí ước tính của đơn.</Alert>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          isLoading={isBusy && pendingAction === 'compare'}
          disabled={isBusy}
          onClick={() => void compare()}
        >
          So sánh phí
        </Button>
        <Button isLoading={isBusy && pendingAction === 'book'} disabled={isBusy || !quotes} onClick={() => void book()}>
          Tạo vận đơn cho kiện này
        </Button>
      </div>
    </div>
  );
};
