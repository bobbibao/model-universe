import { Button, DataTable, FormPageSection, type IDataTableColumn, Money } from '@mu/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { AddConditionModal } from './add-condition-modal';
import { type Product, productPath } from '../utils/product';
import type { IProductChoices } from './product-fields';
import { conditionText } from './product-status';
import { StockTransferModal } from './stock-transfer-modal';

export type ModelProduct = Product['products'][number];

interface IModelProductsProps {
  readonly product: Product;
  readonly choices: IProductChoices;
  readonly isAdmin: boolean;
  readonly onChanged: () => Promise<void>;
}

/** Every combination of the model the shop keeps, each a product of its own. */
export const ModelProducts = ({ product, choices, isAdmin, onChanged }: IModelProductsProps) => {
  const [modal, setModal] = useState<'add' | 'transfer'>();
  const others = product.products.filter(({ id }) => id !== product.id);
  const close = (): void => {
    setModal(undefined);
  };

  const columns: readonly IDataTableColumn<ModelProduct>[] = [
    {
      key: 'sku',
      header: 'SKU',
      render: ({ id, sku }) =>
        id === product.id ? (
          <span className="font-semibold">{sku} (đang mở)</span>
        ) : (
          <Link to={productPath(id)} className="font-medium underline-offset-4 hover:underline">
            {sku}
          </Link>
        ),
    },
    { key: 'condition', header: 'Loại hàng và tình trạng', className: 'min-w-48', render: conditionText },
    {
      key: 'sellingPriceVnd',
      header: 'Giá bán thực',
      render: ({ sellingPriceVnd }) =>
        sellingPriceVnd === null ? 'Chưa có' : <Money amountVnd={sellingPriceVnd} size="sm" />,
    },
    { key: 'stock', header: 'Tồn kho' },
    { key: 'isArchived', header: 'Hiển thị', render: ({ isArchived }) => (isArchived ? 'Tạm ngưng' : 'Đang bán') },
  ];

  return (
    <FormPageSection
      title="Các sản phẩm của mẫu này"
      description="Mỗi tổ hợp loại hàng và tình trạng có giá và tồn kho riêng."
      actions={
        <>
          {isAdmin && product.stock > 0 && others.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setModal('transfer');
              }}
            >
              Chuyển tình trạng
            </Button>
          ) : null}
          <Button
            size="sm"
            disabled={product.needsReview}
            onClick={() => {
              setModal('add');
            }}
          >
            Thêm tổ hợp
          </Button>
        </>
      }
    >
      <DataTable
        columns={columns}
        data={product.products}
        rowKey={({ id }) => id}
        isRowLink
        labels={{ tableRegion: 'Các sản phẩm của mẫu này', recordCount: (count) => `${count} sản phẩm` }}
      />
      {modal === 'add' ? <AddConditionModal product={product} nodes={choices.nodes} onClose={close} /> : null}
      {modal === 'transfer' ? (
        <StockTransferModal product={product} targets={others} onClose={close} onTransferred={onChanged} />
      ) : null}
    </FormPageSection>
  );
};
