import type { operations } from '@mu/api-client';
import { Button, FormField, Input, useDebouncedValue } from '@mu/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import type { ProductRow } from '../utils/product';

const RESULTS = 10;

type ShelfState = Extract<
  NonNullable<NonNullable<operations['ProductShelfController_list_v1']['parameters']['query']>['state']>,
  readonly unknown[]
>[number];

interface IProductPickerProps {
  readonly label: ReactNode;
  readonly error?: string | undefined;
  readonly takenIds?: readonly number[];
  /** Only products in one of these states are offered; left out, all of them. */
  readonly states?: readonly ShelfState[];
  /** What else tells the products apart here. */
  readonly detailOf?: (product: ProductRow) => string;
  /** Products this page can do nothing with. */
  readonly isBlocked?: (product: ProductRow) => boolean;
  readonly bulk?: {
    readonly limit: number;
    readonly onPick: (products: readonly ProductRow[]) => void;
  };
  readonly onPick: (product: ProductRow) => void;
}

/** Finds one product by its name, brand or SKU. */
export const ProductPicker = ({
  label,
  error,
  takenIds = [],
  states,
  detailOf,
  isBlocked,
  bulk,
  onPick,
}: IProductPickerProps) => {
  const [text, setText] = useState('');
  const wanted = useDebouncedValue(text.trim());
  const perPage = bulk?.limit ?? RESULTS;
  const [result, setResult] = useState<{
    readonly query: string;
    readonly items: readonly ProductRow[];
    readonly total: number;
  }>();
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (!wanted) return;
    let isCurrent = true;
    const search = async (): Promise<void> => {
      try {
        const query = { q: wanted, perPage, sort: 'name', direction: 'asc' } as const;
        const state = states ? { state: [...states] } : {};
        const { items, total } = bodyOf(
          await shopApi.GET('/api/v1/admin/products', { params: { query: { ...query, ...state } } }),
        );
        if (!isCurrent) return;
        setResult({ query: wanted, items, total });
        setProblem(undefined);
      } catch (error) {
        if (isCurrent) setProblem(problemMessage(error));
      }
    };
    void search();
    return () => {
      isCurrent = false;
    };
  }, [wanted, states, perPage]);

  const found = result?.query === text.trim() && !problem ? result.items : undefined;
  const eligible = bulk && found ? found.filter((item) => !takenIds.includes(item.id) && !isBlocked?.(item)) : [];
  const clear = () => {
    setText('');
    setResult(undefined);
  };

  return (
    <div className="flex flex-col gap-2">
      <FormField label={label} error={problem ?? error}>
        {(attrs) => (
          <Input
            {...attrs}
            type="search"
            autoComplete="off"
            placeholder="Tìm theo tên hoặc SKU…"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
        )}
      </FormField>
      {result && found ? (
        <>
          <p role="status" className="sr-only">
            {found.length === 0 ? 'Không tìm thấy sản phẩm.' : `Tìm thấy ${found.length} sản phẩm.`}
          </p>
          {bulk && (result.total > found.length || eligible.length + takenIds.length > bulk.limit) ? (
            <p role="status" className="text-sm">
              Hãy thu hẹp tìm kiếm để chọn cùng lúc tối đa {bulk.limit} sản phẩm.
            </p>
          ) : bulk && eligible.length > 1 ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                bulk.onPick(eligible);
                clear();
              }}
            >
              Chọn cả {eligible.length} sản phẩm phù hợp
            </Button>
          ) : null}
          <ul
            aria-label="Sản phẩm tìm thấy"
            className="max-h-72 overflow-y-auto rounded-control border border-ivory-line dark:border-strokedark"
          >
            {found.length === 0 ? (
              <li className="px-4 py-3 text-sm text-muted dark:text-bodydark">Không tìm thấy sản phẩm.</li>
            ) : null}
            {found.map((product) => {
              const isTaken = takenIds.includes(product.id);
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    disabled={isTaken || isBlocked?.(product)}
                    onClick={() => {
                      clear();
                      onPick(product);
                    }}
                    className="flex min-h-11 w-full cursor-pointer flex-col px-4 py-2 text-left text-sm hover:bg-fill disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-meta-4"
                  >
                    <span className="font-medium">{product.name}</span>
                    <span className="text-xs text-muted dark:text-bodydark">
                      {product.sku} · Tồn {product.stock}
                      {product.isArchived ? ' · Tạm ngưng' : ''}
                      {isTaken ? ' · Đã chọn' : ''}
                      {detailOf ? ` · ${detailOf(product)}` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
};
