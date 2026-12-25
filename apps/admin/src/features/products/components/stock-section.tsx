import { Button, formatDateTime, FormPageSection } from '@mu/ui';
import { useRef, useState } from 'react';
import { useReturnFocus } from '../../../components/focus-management';
import type { Product } from '../utils/product';
import { ADJUSTMENT_REASON_LABELS, type StockAdjustment } from '../utils/stock-adjustment';
import { StockAdjustmentModal } from './stock-adjustment-modal';

interface IStockSectionProps {
  readonly product: Product;
  readonly adjustments: readonly StockAdjustment[];
  readonly canAdjust: boolean;
  readonly onChanged: () => Promise<void>;
}

export const StockSection = ({ product, adjustments, canAdjust, onChanged }: IStockSectionProps) => {
  const section = useRef<HTMLElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  useReturnFocus(isOpen, section);

  return (
    <FormPageSection
      ref={section}
      title="Tồn kho"
      description="Phiếu nhập và đơn hàng tự cập nhật số này. Khi số thực tế khác, hãy điều chỉnh và ghi lý do."
      actions={
        canAdjust ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setIsOpen(true);
            }}
          >
            Điều chỉnh tồn kho
          </Button>
        ) : undefined
      }
    >
      <p className="text-sm">
        Sẵn bán: <strong className="tabular-nums">{product.stock}</strong>
      </p>
      {adjustments.length > 0 ? (
        <details className="mt-3 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium">
            Lịch sử điều chỉnh ({adjustments.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
            {adjustments.map(({ id, createdAt, stockBefore, stockAfter, reason, note, adjustedByName }) => (
              <li key={id}>
                {[
                  formatDateTime(createdAt),
                  `${stockBefore} → ${stockAfter}`,
                  ADJUSTMENT_REASON_LABELS[reason],
                  note,
                  adjustedByName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {isOpen ? (
        <StockAdjustmentModal
          products={[product]}
          onClose={() => {
            setIsOpen(false);
          }}
          onAdjusted={onChanged}
        />
      ) : null}
    </FormPageSection>
  );
};
