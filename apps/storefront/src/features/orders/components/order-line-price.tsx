import { useShopFormat } from '@/hooks/use-shop-format';
import type { IShownLine } from '../utils/order-prices';

export interface IOrderLinePriceProps {
  readonly line: IShownLine;
  readonly className?: string;
}

/** What was paid for a line, with its list price struck beside it when that is higher. */
export const OrderLinePrice = ({ line: { lineVnd, listLineVnd }, className = '' }: IOrderLinePriceProps) => {
  const { money } = useShopFormat();
  return (
    <span className={`order-line-price ${className}`.trim()}>
      <b>{money(lineVnd)}</b>
      {listLineVnd !== null && <s>{money(listLineVnd)}</s>}
    </span>
  );
};
