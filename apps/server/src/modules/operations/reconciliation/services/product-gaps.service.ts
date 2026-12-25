import { Inject, Injectable } from '@nestjs/common';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { PricingFacade } from '../../../catalog/pricing/index.js';
import { type ISaleItem, ProductsFacade } from '../../../catalog/products/index.js';
import { LoyaltyFacade } from '../../../customers/loyalty/index.js';
import { ShippingFacade } from '../../../sales/shipping/index.js';
import { NotificationsFacade } from '../../notifications/index.js';

const NO_CODES = 'Mã giảm giá (trừ mã thành viên và freeship) sẽ không áp dụng cho giỏ có sản phẩm này.';

/** What will fail for a customer, in the words of the shop. */
const GAPS = {
  noCost: `Thiếu giá vốn (giá nhập). ${NO_CODES}`,
  noProfit: `Giá bán không cao hơn giá vốn. ${NO_CODES}`,
  noApproval: `Giá bán chưa được duyệt. ${NO_CODES}`,
  oversize:
    'Kích thước hộp lớn hơn mọi thùng carton đang dùng: không tính được phí giao hàng, khách không đặt giao được. Kiểm tra lại kích thước đóng gói hoặc thêm thùng lớn hơn.',
  estimated:
    'Chưa nhập kích thước đóng gói: phí giao hàng đang ước tính theo hộp mặc định, có thể lệch so với thực tế.',
} as const;

/** Tells staff what is missing of the products on sale, before a customer runs into it. */
@Injectable()
export class ProductGapsService {
  constructor(
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly shipping: ShippingFacade,
    private readonly notifications: NotificationsFacade,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** One quiet entry for each product, which ends by itself once everything is there or the product is not sold. */
  async check(): Promise<void> {
    const items = await this.products.listOwnOnSale();
    const gapsOf = await this.gapsOf(items);
    const alerts = items.flatMap((item) => {
      const gaps = gapsOf(item);
      if (gaps.length === 0) return [];
      return {
        dedupeKey: `catalog_issue:${item.id}`,
        title: `Sản phẩm cần bổ sung dữ liệu: ${item.name}`,
        lines: [`#${item.id} · SKU ${item.sku}`, ...gaps.map((gap) => `• ${GAPS[gap]}`)],
      };
    });
    await this.unitOfWork.run((transaction) =>
      this.notifications.keepAlerts({ kind: 'catalog_issue', alerts }, transaction),
    );
  }

  private async gapsOf(items: readonly ISaleItem[]): Promise<(item: ISaleItem) => (keyof typeof GAPS)[]> {
    const [costs, untrusted, packing] = await Promise.all([
      this.pricing.unitCosts(items),
      this.loyalty.listUntrustedPrices(items),
      this.shipping.checkPackaging(items),
    ]);
    return ({ id, listPriceVnd }) => {
      const costVnd = costs.get(id) ?? 0;
      return [
        ...(costVnd > 0 ? [] : (['noCost'] as const)),
        ...(costVnd > 0 && listPriceVnd <= costVnd ? (['noProfit'] as const) : []),
        ...(untrusted.has(id) ? (['noApproval'] as const) : []),
        ...(packing.oversize.has(id) ? (['oversize'] as const) : []),
        ...(packing.estimated.has(id) ? (['estimated'] as const) : []),
      ];
    };
  }
}
