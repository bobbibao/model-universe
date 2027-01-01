import { Button } from '@mu/ui';
import type { SaleChange } from './sale-state-modal';

export type ProductChange = 'edit' | 'stock' | SaleChange;

interface ISelectionBarProps {
  readonly count: number;
  readonly onChange: (change: ProductChange) => void;
  readonly onClear: () => void;
}

/**
 * What can be done with the chosen products. At a desk it stands in for the filters, so that no row moves; on a phone it
 * stays at the lower edge, however far the list is scrolled.
 */
export const SelectionBar = ({ count, onChange, onClear }: ISelectionBarProps) => (
  <div
    role="region"
    aria-label="Thao tác với sản phẩm đã chọn"
    className="flex flex-wrap items-center gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:border-admin-line max-md:bg-surface max-md:p-3 max-md:shadow-mu-md max-md:dark:border-strokedark max-md:dark:bg-boxdark"
  >
    <span className="mr-1 text-sm font-semibold max-md:grow">Đã chọn {count}</span>
    <Button size="sm" variant="ghost" className="md:order-last" onClick={onClear}>
      Bỏ chọn
    </Button>
    <span aria-hidden="true" className="h-0 basis-full md:hidden" />
    <Button
      size="sm"
      variant="danger"
      className="max-md:grow max-md:basis-[40%]"
      onClick={() => {
        onChange('stop');
      }}
    >
      Ngưng bán
    </Button>
    <Button
      size="sm"
      variant="secondary"
      className="max-md:grow max-md:basis-[40%]"
      onClick={() => {
        onChange('resume');
      }}
    >
      Bán lại
    </Button>
    <Button
      size="sm"
      variant="secondary"
      className="max-md:grow max-md:basis-[40%]"
      onClick={() => {
        onChange('edit');
      }}
    >
      Sửa hàng loạt
    </Button>
    <Button
      size="sm"
      variant="secondary"
      className="max-md:grow max-md:basis-[40%]"
      onClick={() => {
        onChange('stock');
      }}
    >
      Điều chỉnh tồn
    </Button>
  </div>
);
