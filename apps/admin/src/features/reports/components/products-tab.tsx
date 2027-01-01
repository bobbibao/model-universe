import { Arrive, FormPageSection, Money } from '@mu/ui';
import { Link } from 'react-router';
import { countText } from '../utils/report';
import {
  bandSlices,
  CONDITIONS,
  daysText,
  named,
  percentText,
  priceText,
  type ProductStatistics,
  type RankedProduct,
  shareOf,
} from '../utils/statistics';
import {
  Figures,
  FigureTable,
  type IFigure,
  type IFigureColumn,
  Pair,
  productColumn,
  Ranking,
  Section,
  SliceList,
} from './statistics-parts';

const figuresOf = ({ profit, stock }: ProductStatistics): readonly IFigure[] => [
  {
    ...{ label: 'Mẫu đang bán', now: stock.listed },
    detail: `${countText(stock.inStock)} còn hàng · ${countText(stock.outOfStock)} hết hàng`,
  },
  {
    ...{ label: 'Hàng trong kho hiện tại', now: stock.valueAtCostVnd, unit: 'money' },
    detail: `${countText(stock.units)} sản phẩm, theo giá vốn`,
  },
  { label: 'Hơn 60 ngày chưa bán', now: stock.slowMovers, detail: 'Còn hàng, chưa bán trong 60 ngày' },
  {
    ...{ label: 'Lãi gộp ước tính', now: profit.grossProfitVnd, unit: 'money', isLead: true },
    detail: `Biên ${percentText(shareOf(profit.grossProfitVnd, profit.netSalesVnd))} · ${profit.coveredUnits}/${profit.units} sản phẩm có giá vốn`,
  },
];

const INTEREST: readonly IFigureColumn<RankedProduct>[] = [
  { header: 'Lượt xem', render: ({ views }) => countText(views) },
  { header: 'Thêm giỏ', render: ({ cartAdds }) => countText(cartAdds) },
  { header: 'Yêu thích', render: ({ wishes }) => countText(wishes) },
];
const STOCK: IFigureColumn<RankedProduct> = { header: 'Tồn kho', render: ({ stock }) => countText(stock) };
const SOLD: IFigureColumn<RankedProduct> = { header: 'Đã bán', render: ({ units }) => countText(units) };

/** What is in stock, what sells, and what customers look at without buying. */
export const ProductsTab = ({ report }: { readonly report: ProductStatistics }) => {
  const { stock, recommendations } = report;
  return (
    <div className="space-y-8">
      <Section title="Kho và lãi" note="Tồn kho lúc này; lãi gộp theo giá vốn từng lô hàng">
        <Figures figures={figuresOf(report)} />
        <Pair>
          <SliceList title="Hàng tồn theo thời gian đăng" slices={bandSlices(stock.ageDays, daysText)} unit="mẫu" />
          <SliceList title="Vốn tồn theo nhóm" slices={named(stock.byCategory)} unit="chiếc" isByAmount />
        </Pair>
      </Section>
      <Section title="Bán chạy" note="Tiền hàng sau giảm giá">
        <Arrive className="grid min-w-0">
          <FigureTable
            title="Bảng xếp hạng mẫu bán chạy"
            emptyText="Chưa có đơn trong kỳ."
            rows={report.bestSellers}
            rowKey={({ productId }) => productId}
            columns={[
              productColumn,
              SOLD,
              { header: 'Tiền hàng', render: ({ netSalesVnd }) => <Money amountVnd={netSalesVnd} size="sm" /> },
              {
                header: 'Lãi gộp',
                render: ({ netSalesVnd, costVnd }) =>
                  costVnd === null ? '—' : <Money amountVnd={netSalesVnd - costVnd} size="sm" />,
              },
              ...INTEREST,
              { header: 'Mua trên xem', render: ({ units, views }) => percentText(shareOf(units, views)) },
            ]}
          />
        </Arrive>
        <Pair>
          <SliceList title="Theo nhóm hàng" slices={named(report.categories)} unit="chiếc" isByAmount />
          <SliceList
            title="Lãi gộp theo nhóm hàng"
            description="Chỉ các mẫu có giá vốn"
            slices={named(report.categoryProfits)}
            unit="chiếc"
            isByAmount
          />
        </Pair>
        <Pair>
          <SliceList title="Theo hãng" slices={named(report.brands)} unit="chiếc" isByAmount />
          <SliceList title="Theo tình trạng" slices={named(report.conditions, CONDITIONS)} unit="chiếc" isByAmount />
        </Pair>
        <Arrive className="grid min-w-0">
          <SliceList title="Theo khoảng giá" slices={bandSlices(report.priceBands, priceText)} unit="chiếc" />
        </Arrive>
      </Section>
      <Section title="Khách quan tâm gì" note="Lượt xem, thêm giỏ và yêu thích trong kỳ">
        <Arrive className="grid min-w-0">
          <FigureTable
            title="Hết hàng, khách vẫn quan tâm"
            description="Nên nhập lại"
            emptyText="Không có mẫu hết hàng nào được hỏi."
            rows={report.toRestock}
            rowKey={({ productId }) => productId}
            columns={[
              productColumn,
              ...INTEREST,
              { header: 'Bán trong 90 ngày', render: ({ soldIn90Days }) => countText(soldIn90Days) },
            ]}
          />
        </Arrive>
        <Arrive className="grid min-w-0">
          <FigureTable
            title="Xem nhiều, chưa bán"
            description="Còn hàng, chưa có đơn trong kỳ: nên xem lại ảnh, giá hoặc ưu đãi"
            emptyText="Không có mẫu nào như vậy."
            rows={report.viewedNotSold}
            rowKey={({ productId }) => productId}
            columns={[
              productColumn,
              STOCK,
              ...INTEREST,
              { header: 'Giỏ trên xem', render: ({ cartAdds, views }) => percentText(shareOf(cartAdds, views)) },
            ]}
          />
        </Arrive>
        <Arrive className="grid min-w-0">
          <FigureTable
            title="Mức quan tâm và số bán"
            description="Các mẫu được xem hoặc bán nhiều nhất"
            emptyText="Chưa có lượt xem trong kỳ."
            rows={report.interest}
            rowKey={({ productId }) => productId}
            columns={[productColumn, ...INTEREST, SOLD, STOCK]}
          />
        </Arrive>
        <Pair>
          <Ranking
            title="Được yêu thích nhất"
            emptyText="Chưa có lượt yêu thích trong kỳ."
            items={report.mostWished}
            itemKey={({ productId }) => productId}
            nameOf={({ productId, name }) => (
              <Link to={`/products/${productId}`} className="hover:underline">
                {name}
              </Link>
            )}
            detailOf={({ wishes, stock: units }) =>
              `${countText(wishes)} lượt · ${units > 0 ? `còn ${countText(units)}` : 'hết hàng'}`
            }
          />
          <FormPageSection look="mist" title="Gợi ý sản phẩm">
            <p className="text-sm">
              Hiện {countText(recommendations.impressions)} lần · khách bấm {countText(recommendations.clicks)} lần (
              {percentText(shareOf(recommendations.clicks, recommendations.impressions))}) · thêm vào giỏ{' '}
              {countText(recommendations.cartAdds)} lần
            </p>
          </FormPageSection>
        </Pair>
      </Section>
    </div>
  );
};
