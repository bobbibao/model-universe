import type { operations } from '@mu/api-client';
import { Button, DataTable, type IDataTableColumn, ListPage, Money, StatCard } from '@mu/ui';
import { Link, useLoaderData } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { ITEM_TYPE_OPTIONS } from '../../conditions/utils/condition-tree';

type StockStats = operations['ProductShelfController_stats_v1']['responses'][200]['content']['application/json'];
type BrandRow = StockStats['brands'][number];
type ConditionRow = StockStats['conditions'][number];

export const loader = async (): Promise<StockStats> => bodyOf(await shopApi.GET('/api/v1/admin/products/stats'));

const BRAND_COLUMNS: readonly IDataTableColumn<BrandRow>[] = [
  { key: 'brandName', header: 'Hãng', isSortable: true },
  { key: 'models', header: 'Số mẫu', isSortable: true },
  { key: 'inStock', header: 'Dòng có hàng', isSortable: true },
  { key: 'stock', header: 'Số lượng tồn', isSortable: true },
  {
    key: 'costVnd',
    header: 'Vốn tồn',
    isSortable: true,
    render: ({ costVnd }) => <Money amountVnd={costVnd} size="sm" />,
  },
  {
    key: 'sellingValueVnd',
    header: 'Giá bán × tồn',
    isSortable: true,
    render: ({ sellingValueVnd }) => <Money amountVnd={sellingValueVnd} size="sm" />,
  },
];

const labelOf = (condition: string): string =>
  ITEM_TYPE_OPTIONS.find(({ value }) => value === condition)?.label ?? condition;

const CONDITION_COLUMNS: readonly IDataTableColumn<ConditionRow>[] = [
  { key: 'condition', header: 'Loại hàng', render: ({ condition }) => labelOf(condition) },
  { key: 'products', header: 'Số dòng', isSortable: true },
  { key: 'inStock', header: 'Dòng có hàng', isSortable: true },
  { key: 'stock', header: 'Số lượng tồn', isSortable: true },
];

export const Page = () => {
  const { totals, brands, conditions } = useLoaderData<typeof loader>();
  return (
    <ListPage
      title="Phân tích tồn kho"
      subtitle="Hàng của cửa hàng đang bán, không gồm hàng tạm ngưng và hàng của đối tác. Giá trị ở đây không phải doanh thu."
      actions={
        <Button asChild variant="secondary">
          <Link to="/products">Danh sách mô hình</Link>
        </Button>
      }
      stats={
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Tổng số lượng tồn" value={totals.stock} detail="Tổng số chiếc đang có" iconName="box" />
          <StatCard
            label="Dòng có hàng"
            value={totals.inStock}
            detail={`${totals.outOfStock} dòng hết hàng, ${totals.products} dòng đang bán`}
            iconName="package"
          />
          <StatCard
            label="Số mẫu"
            value={totals.models}
            detail={`${totals.names} tên khác nhau, ${totals.brands} hãng`}
            iconName="columns"
          />
          <StatCard
            label="Số ngày tồn kho trung bình"
            value={totals.averageDaysInStock.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
            detail="Tính từ ngày nhập của các dòng còn hàng"
            iconName="clock"
          />
          <StatCard
            label="Tổng vốn hàng tồn"
            amountVnd={totals.costVnd}
            detail="Theo giá vốn từng lô hàng, chưa gồm chi phí khác"
            iconName="receipt"
          />
          <StatCard
            label="Giá bán × tồn"
            amountVnd={totals.sellingValueVnd}
            detail="Theo giá bán thực"
            iconName="coin"
          />
          <StatCard label="Giá niêm yết × tồn" amountVnd={totals.listValueVnd} iconName="percent" />
          <StatCard
            label="Còn hàng nhưng thiếu giá vốn"
            value={totals.withoutCost}
            tone={totals.withoutCost > 0 ? 'warning' : 'default'}
            iconName="alert"
          />
        </div>
      }
      contentClassName="flex flex-col gap-6"
    >
      <DataTable
        title="Theo hãng"
        columns={BRAND_COLUMNS}
        data={brands}
        rowKey={({ brandName }) => brandName}
        defaultSort={{ key: 'stock', direction: 'desc' }}
        labels={{ recordCount: (count) => `${count} hãng` }}
      />
      <DataTable
        title="Theo loại hàng"
        columns={CONDITION_COLUMNS}
        data={conditions}
        rowKey={({ condition }) => condition}
        labels={{ recordCount: (count) => `${count} loại hàng` }}
      />
    </ListPage>
  );
};
