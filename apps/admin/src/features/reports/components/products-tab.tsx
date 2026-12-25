import { FormPageSection, Money, StatCard } from '@mu/ui';
import { downloadCsv } from '../../../lib/utils/csv';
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
import { productStatisticsRows } from '../utils/statistics-file';
import { PeriodLine, ProductList, SliceList } from './statistics-parts';

const interestText = ({ views, cartAdds, wishes }: RankedProduct): string =>
  `${views} lượt xem · ${cartAdds} vào giỏ · ${wishes} yêu thích`;

export const ProductsTab = ({ report }: { readonly report: ProductStatistics }) => {
  const { profit, stock, recommendations } = report;
  return (
    <div className="space-y-6">
      <PeriodLine
        report={report}
        onDownload={() => {
          downloadCsv(`san-pham_${report.from}_${report.to}.csv`, productStatisticsRows(report));
        }}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Lãi gộp ước tính"
          amountVnd={profit.grossProfitVnd}
          detail={`Theo giá vốn hiện tại của ${profit.coveredUnits}/${profit.units} sản phẩm đã đặt`}
        />
        <StatCard
          label="Biên lãi gộp"
          value={percentText(shareOf(profit.grossProfitVnd, profit.netSalesVnd))}
          detail="Chỉ tính sản phẩm đã có giá vốn"
        />
        <StatCard
          label="Hàng trong kho hiện tại"
          amountVnd={stock.valueAtCostVnd}
          detail={`${stock.units} sản phẩm, theo giá vốn`}
        />
        <StatCard
          label="Hơn 60 ngày chưa bán"
          value={stock.slowMovers}
          detail={`${stock.inStock} mô hình còn hàng, ${stock.outOfStock} hết hàng`}
        />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <ProductList
          title="Bán chạy"
          description="Theo tiền hàng đã đặt trong kỳ"
          products={report.bestSellers}
          detailOf={({ units, netSalesVnd }) => (
            <>
              {units} chiếc · <Money amountVnd={netSalesVnd} size="sm" />
            </>
          )}
        />
        <ProductList
          title="Nên nhập lại"
          description="Đã hết hàng, khách vẫn quan tâm"
          products={report.toRestock}
          detailOf={(product) => (
            <>
              {interestText(product)}
              <span className="block text-xs text-muted dark:text-bodydark">
                Bán {product.soldIn90Days} chiếc trong 90 ngày qua
              </span>
            </>
          )}
        />
        <ProductList
          title="Xem nhiều, chưa bán"
          description="Còn hàng, chưa có đơn trong kỳ"
          products={report.viewedNotSold}
          detailOf={interestText}
        />
        <ProductList
          title="Được yêu thích nhất"
          description="Khách thêm vào danh sách yêu thích trong kỳ"
          products={report.mostWished}
          detailOf={({ wishes, stock: units }) => `${wishes} lượt · còn ${units} chiếc`}
        />
        <SliceList title="Theo nhóm hàng" slices={named(report.categories)} unit="chiếc" />
        <SliceList title="Theo hãng" slices={named(report.brands)} unit="chiếc" />
        <SliceList title="Theo tình trạng" slices={named(report.conditions, CONDITIONS)} unit="chiếc" />
        <SliceList title="Theo khoảng giá" slices={bandSlices(report.priceBands, priceText)} unit="chiếc" />
        <SliceList
          title="Lãi gộp theo nhóm hàng"
          description="Ước tính theo giá vốn hiện tại"
          slices={named(report.categoryProfits)}
          unit="chiếc"
        />
        <FormPageSection title="Gợi ý sản phẩm">
          <p className="text-sm">
            Hiện {recommendations.impressions} lần · khách bấm {recommendations.clicks} lần (
            {percentText(shareOf(recommendations.clicks, recommendations.impressions))}) · thêm vào giỏ{' '}
            {recommendations.cartAdds} lần
          </p>
        </FormPageSection>
        <SliceList
          title="Hàng tồn theo thời gian đăng"
          description="Lúc này, theo giá vốn"
          slices={bandSlices(stock.ageDays, daysText)}
          unit="mô hình"
        />
        <SliceList
          title="Hàng tồn theo nhóm"
          description="Lúc này, theo giá vốn"
          slices={named(stock.byCategory)}
          unit="chiếc"
        />
      </div>
    </div>
  );
};
