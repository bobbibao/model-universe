import { Button, Checkbox, FormPageSection, formatVnd, Image, SearchBox } from '@mu/ui';
import { useState } from 'react';
import type { MarketedProduct } from '../utils/draft';

const searchKey = (text: string): string =>
  text.normalize('NFD').replaceAll(/\p{M}/gu, '').replaceAll(/đ/gi, 'd').toLowerCase();

interface IDraftProductsProps {
  readonly products: readonly MarketedProduct[];
  readonly skus: readonly string[];
  readonly onChange: (skus: readonly string[]) => void;
}

export const DraftProducts = ({ products, skus, onChange }: IDraftProductsProps) => {
  const [typed, setTyped] = useState('');
  const [isOnlyChosen, setIsOnlyChosen] = useState(false);
  const wanted = searchKey(typed.trim());
  const found = products.filter(
    ({ name, sku }) => (!isOnlyChosen || skus.includes(sku)) && searchKey(`${name} ${sku}`).includes(wanted),
  );
  return (
    <FormPageSection title="Sản phẩm" description="Có thể chọn nhiều sản phẩm. Ảnh chính của chúng được thêm tự động.">
      <div className="flex flex-col gap-3">
        <SearchBox
          value={typed}
          onValueChange={setTyped}
          placeholder="Tìm theo tên hoặc mã sản phẩm"
          aria-label="Tìm sản phẩm"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Checkbox
            label={`Chỉ hiện đã chọn (${skus.length})`}
            checked={isOnlyChosen}
            onCheckedChange={(isChecked) => {
              setIsOnlyChosen(isChecked === true);
            }}
          />
          <Button
            variant="ghost"
            size="sm"
            disabled={skus.length === 0}
            onClick={() => {
              onChange([]);
            }}
          >
            Bỏ chọn tất cả
          </Button>
        </div>
        <ul
          aria-label="Sản phẩm có thể chọn"
          className="max-h-80 overflow-y-auto rounded-control border border-ivory-line dark:border-strokedark"
        >
          {found.length === 0 ? <li className="px-4 py-3 text-sm">Không tìm thấy sản phẩm.</li> : null}
          {found.map(({ sku, name, imageUrl, listPriceVnd }) => (
            <li key={sku}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-fill dark:hover:bg-meta-4">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand"
                  checked={skus.includes(sku)}
                  onChange={({ target }) => {
                    onChange(target.checked ? [...skus, sku] : skus.filter((chosen) => chosen !== sku));
                  }}
                />
                <Image
                  src={imageUrl}
                  alt=""

                  className="size-full"
                  containerClassName="size-10 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block font-medium">{name}</span>
                  <span className="block text-xs text-muted dark:text-bodydark">
                    {sku} · {formatVnd(listPriceVnd)}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </FormPageSection>
  );
};
