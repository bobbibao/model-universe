import { FormPageSection, Money } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { percentText, type RankedProduct, shareOf, type Slice } from '../utils/statistics';

interface ISliceListProps {
  readonly title: string;
  readonly description?: string | undefined;
  readonly slices: readonly Slice[];
  readonly unit: string;
  readonly hasAmounts?: boolean;
}

/** Each group with its share of all and its goods after the discount. */
export const SliceList = ({ title, description, slices, unit, hasAmounts = true }: ISliceListProps) => {
  const total = slices.reduce((sum, { count }) => sum + count, 0);
  return (
    <FormPageSection title={title} description={description} className="p-4 sm:p-5">
      {slices.length === 0 ? <p className="text-sm">Chưa có số liệu trong kỳ.</p> : null}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {slices.map(({ label, count, amountVnd }) => (
          <li key={label} className="flex justify-between gap-4 py-1.5">
            <span className="min-w-0 wrap-anywhere">{label}</span>
            <span className="shrink-0 text-right">
              {count} {unit} ({percentText(shareOf(count, total))})
              {hasAmounts ? (
                <>
                  {' '}
                  · <Money amountVnd={amountVnd} size="sm" />
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </FormPageSection>
  );
};

interface IProductListProps {
  readonly title: string;
  readonly description: string;
  readonly products: readonly RankedProduct[];
  readonly detailOf: (product: RankedProduct) => ReactNode;
}

export const ProductList = ({ title, description, products, detailOf }: IProductListProps) => (
  <FormPageSection title={title} description={description} className="p-4 sm:p-5">
    {products.length === 0 ? <p className="text-sm">Không có mô hình nào.</p> : null}
    <ol className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
      {products.map((product) => (
        <li key={product.productId} className="flex justify-between gap-4 py-1.5">
          <Link to={`/products/${product.productId}`} className="min-w-0 wrap-anywhere hover:underline">
            {product.name}
          </Link>
          <span className="shrink-0 text-right">{detailOf(product)}</span>
        </li>
      ))}
    </ol>
  </FormPageSection>
);
