import { Button, formatVnd, Money, useToast } from '@mu/ui';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import { carrierNameOf } from '../utils/carrier';
import { type Delivery, kg, type Parcel, parcelsToBook, type StoredPlan, waybillOf } from '../utils/delivery';
import { planAgain } from '../utils/delivery-writes';

/** Where each box lies in the carton, seen from above; a box further up is darker. */
const TopView = ({ parcel }: { readonly parcel: Parcel }) => {
  const boxes = parcel.placements.map(({ x, y, z, lengthCm, widthCm }) => ({
    ...{ x: Number(x) || 0, y: Number(y) || 0, z: Number(z) || 0 },
    ...{ width: Number(lengthCm) || 0, height: Number(widthCm) || 0 },
  }));
  if (boxes.length === 0) return null;
  const layers = [...new Set(boxes.map(({ z }) => z))].toSorted((one, other) => one - other);
  const width = Math.max(1, ...boxes.map((box) => box.x + box.width));
  const height = Math.max(1, ...boxes.map((box) => box.y + box.height));
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Cách xếp trong thùng ${parcel.cartonCode}, nhìn từ trên`}
      className="w-20 shrink-0 self-start rounded-control border border-line-strong bg-fill p-1 text-brand dark:border-form-strokedark dark:bg-meta-4"
    >
      {boxes.map(({ x, y, z, ...size }) => (
        <rect
          key={`${x} ${y} ${z}`}
          x={x}
          y={y}
          {...size}
          fill="currentColor"
          fillOpacity={0.3 + (0.6 * (layers.indexOf(z) + 1)) / layers.length}
          stroke="currentColor"
          strokeWidth={0.4}
        />
      ))}
    </svg>
  );
};

const ParcelLine = ({ parcel, delivery, count }: { parcel: Parcel; delivery: Delivery; count: number }) => {
  const waybill = waybillOf(delivery, parcel.index);
  return (
    <li className="flex flex-wrap gap-4 py-4 first:pt-0 last:pb-0">
      <TopView parcel={parcel} />
      <div className="min-w-48 grow basis-0 space-y-1">
        <p className="font-medium">
          Kiện {parcel.index}/{count} · {parcel.cartonName} ({parcel.cartonCode})
        </p>
        <p className="text-muted dark:text-bodydark">
          {parcel.outerCm.join(' × ')} cm · cân thật {kg(parcel.actualWeightGram)} · tính phí{' '}
          {kg(parcel.billableWeightGram)}
        </p>
        <ul>
          {parcel.items.map(({ orderItemId, name, quantity }) => (
            <li key={orderItemId} className="wrap-anywhere">
              {quantity} × {name}
            </li>
          ))}
        </ul>
      </div>
      <p className="shrink-0 sm:text-right">
        <Money amountVnd={parcel.feeVnd} size="sm" className="block" />
        <span className="text-muted dark:text-bodydark">{waybill ? waybill.shopCode : 'Chưa có vận đơn'}</span>
      </p>
    </li>
  );
};

const differenceText = ({ plan, chargedFeeVnd }: StoredPlan): string | null => {
  const differenceVnd = plan.carrierFeeVnd - chargedFeeVnd;
  if (differenceVnd === 0) return null;
  return differenceVnd > 0
    ? `cửa hàng chịu thêm ${formatVnd(differenceVnd)} so với phí khách trả`
    : `rẻ hơn ${formatVnd(-differenceVnd)} so với phí khách trả`;
};

interface IPackagePlanPartProps {
  readonly orderId: number;
  readonly delivery: Delivery;
  readonly stored: StoredPlan;
  readonly isOrderOpen: boolean;
  readonly onChanged: () => Promise<void>;
}

/** How the order is packed. It can be packed another way until a carrier is booked. */
export const PackagePlanPart = ({ orderId, delivery, stored, isOrderOpen, onChanged }: IPackagePlanPartProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const { plan, version, alternatives, estimatedProductIds } = stored;
  const count = plan.parcels.length;
  const canReplan = isOrderOpen && parcelsToBook(delivery).length === count;

  const replan = async (alternative: number | null): Promise<void> => {
    await write(async () => {
      await planAgain(orderId, { expectedVersion: version, alternative });
      await onChanged();
      notify({ tone: 'success', title: 'Đã đổi phương án đóng gói.' });
    });
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1">
        <h3 className="font-semibold">Phương án đóng gói · {count} kiện</h3>
        <p className="text-muted dark:text-bodydark">
          {[
            plan.carrierId === null ? 'Phí ước tính' : carrierNameOf(plan.carrierId),
            `tổng phí ${formatVnd(plan.carrierFeeVnd)}`,
            differenceText(stored),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {estimatedProductIds.length > 0 ? (
        <Alert tone="warning">
          Có sản phẩm chưa nhập kích thước đóng gói nên phương án dùng hộp điển hình. Hãy đo và nhập ở trang sản phẩm.
        </Alert>
      ) : null}
      {canReplan && !plan.carrierRuleVerified ? (
        <p className="text-muted dark:text-bodydark">Giới hạn kích thước của hãng chưa được xác minh.</p>
      ) : null}
      <ol className="divide-y divide-ivory-line dark:divide-strokedark">
        {plan.parcels.map((parcel) => (
          <ParcelLine key={parcel.index} parcel={parcel} delivery={delivery} count={count} />
        ))}
      </ol>
      {canReplan ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-medium">Đóng gói cách khác</summary>
          <ul className="space-y-3">
            {alternatives.map(({ parcels, carrierId, carrierFeeVnd }, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {[
                    `${parcels.length} kiện`,
                    parcels.map(({ cartonCode }) => cartonCode).join(' + '),
                    carrierId === null ? null : carrierNameOf(carrierId),
                    formatVnd(carrierFeeVnd),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void replan(index)}>
                  Dùng phương án này
                </Button>
              </li>
            ))}
            <li>
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void replan(null)}>
                Tính lại phương án
              </Button>
            </li>
          </ul>
        </details>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}
    </div>
  );
};
