import type { ShownOrderLine } from '@/shared/order-line-prices';

// One order line's price as the shop shows prices: what was paid, the list price struck next to it when higher.
export default function OrderLinePrice({
  line,
  quantity,
  money,
  className = '',
}: {
  line: ShownOrderLine;
  quantity: number;
  money: (amount: number) => string;
  className?: string;
}) {
  return (
    <span className={`order-line-price ${className}`.trim()}>
      <b>{money(line.lineVnd)}</b>
      {line.listUnitVnd !== null && <s>{money(line.listUnitVnd * quantity)}</s>}
    </span>
  );
}
