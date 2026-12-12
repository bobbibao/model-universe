import { Op } from 'sequelize';
import AdminAlertModel from '../database/client/models/AdminAlert.Model';
import ProductModel from '../database/client/models/Product.Model';
import Logger from '../../../shared/server/utils/logger';
import { candidatePlans } from '../../../shared/packing/optimizer';
import PackagePlanService from './PackagePlanService';
import PackingService from './PackingService';
import PricingApprovalService from './PricingApprovalService';

// Product data that will make something fail for a customer (owner request 2026-12-13): the shop hears about it on the
// admin alerts page before a customer runs into it, not after. One alert per product, listing all of its problems; it
// is updated when the problems change and resolved by itself once they are fixed. These alerts are quiet (no Telegram,
// no email): they are a to-do list, not an emergency.
//
// Checked for the shop's own products that are on sale (not archived, in stock):
// - pricing the voucher guard cannot use (no cost, price not approved, price not above cost): codes other than member
//   and free-shipping codes are refused for any cart holding the product;
// - a packing size larger than every carton (OVERSIZE): no shipping quote, so the product cannot be ordered for delivery;
// - no packing size of its own: the shipping fee is an estimate from a typical box.
export type CatalogProblem = 'missing_cost' | 'price_unapproved' | 'no_profit' | 'oversize' | 'packaging_estimated';

const PROBLEM_TEXT: Record<CatalogProblem, string> = {
  missing_cost:
    'Thiếu giá vốn (giá nhập). Mã giảm giá (trừ mã thành viên và freeship) sẽ không áp dụng cho giỏ có sản phẩm này.',
  price_unapproved:
    'Giá bán chưa được duyệt. Mã giảm giá (trừ mã thành viên và freeship) sẽ không áp dụng cho giỏ có sản phẩm này.',
  no_profit:
    'Giá bán không cao hơn giá vốn. Mã giảm giá (trừ mã thành viên và freeship) sẽ không áp dụng cho giỏ có sản phẩm này.',
  oversize:
    'Kích thước hộp lớn hơn mọi thùng carton đang dùng: không tính được phí ship, khách không đặt giao hàng được. Kiểm tra lại kích thước đóng gói hoặc thêm thùng lớn hơn.',
  packaging_estimated:
    'Chưa nhập kích thước đóng gói: phí ship đang ước tính theo hộp mặc định, có thể lệch so với thực tế.',
};

// How often the whole catalogue is checked from the background loop (a product saved in the admin is checked at once).
const SWEEP_EVERY_MS = 10 * 60_000;
let lastSweep = 0;

export const catalogAlertKey = (productId: number) => `catalog_issue:${productId}`;

export default class CatalogHealthService {
  private pricing = new PricingApprovalService();
  private packing = new PackingService();
  private plans = new PackagePlanService();

  // The background loop calls this every minute; it does the work at most every SWEEP_EVERY_MS.
  async run() {
    if (Date.now() - lastSweep < SWEEP_EVERY_MS) return;
    lastSweep = Date.now();
    await this.check();
  }

  // Checks the given products (all products on sale when none are given) and updates their alerts.
  async check(productIds?: readonly number[]) {
    const products = await ProductModel.findAll({
      where: productIds
        ? { id: { [Op.in]: [...productIds] } }
        : { isArchived: false, partnerId: null, stock: { [Op.gt]: 0 } },
    });
    const problems = await this.problems(products);
    for (const product of products) await this.sync(product, problems.get(product.id) ?? []);
    // Products no longer on sale (archived, sold out, deleted) do not keep an open alert.
    const checked = new Set(products.map((product) => catalogAlertKey(product.id)));
    const open = await AdminAlertModel.findAll({
      where: {
        kind: 'catalog_issue',
        status: 'open',
        ...(productIds ? { dedupeKey: { [Op.in]: productIds.map(catalogAlertKey) } } : {}),
      },
    });
    for (const alert of open) if (!checked.has(alert.dedupeKey)) await alert.update({ status: 'resolved' });
  }

  // Fire-and-forget re-check after an admin edit: never fails the edit.
  recheck(productIds: readonly number[]) {
    void this.check(productIds).catch((error) => Logger.ERROR('Catalog health check failed:', error));
  }

  async problems(products: readonly ProductModel[]): Promise<Map<number, CatalogProblem[]>> {
    const onSale = products.filter((product) => !product.isArchived && !product.partnerId && product.stock > 0);
    const result = new Map<number, CatalogProblem[]>(onSale.map((product) => [product.id, []]));
    if (!onSale.length) return result;
    const [{ pricing }, config, cartons] = await Promise.all([
      this.pricing.context(onSale),
      this.packing.config(),
      this.packing.cartons(true),
    ]);
    for (const product of onSale) {
      const found = result.get(product.id)!;
      const effective = pricing.get(product.id);
      const costVnd = effective?.costVnd ?? product.importPrice ?? 0;
      if (!(costVnd > 0)) found.push('missing_cost');
      else if (product.price <= costVnd) found.push('no_profit');
      if (effective && !effective.priceApproved) found.push('price_unapproved');
      const { units, estimatedProductIds } = this.plans.units(
        [{ productId: product.id, name: product.name, quantity: 1, lineTotalVnd: product.price, product }],
        config,
      );
      // With no active cartons at all every product would be flagged; the delivery page already says so.
      if (cartons.length) {
        const { problem } = candidatePlans(units, cartons, config.carriers.default, config.settings);
        if (problem?.code === 'OVERSIZE') found.push('oversize');
      }
      if (estimatedProductIds.length) found.push('packaging_estimated');
    }
    return result;
  }

  // Opens, updates or resolves the product's alert. A problem list the staff already resolved by hand is left alone
  // until it changes.
  private async sync(product: ProductModel, problems: CatalogProblem[]) {
    const dedupeKey = catalogAlertKey(product.id);
    const alert = await AdminAlertModel.findOne({ where: { dedupeKey } });
    if (!problems.length) {
      if (alert?.status === 'open') await alert.update({ status: 'resolved' });
      return;
    }
    const title = `Sản phẩm cần bổ sung dữ liệu: ${product.name}`;
    const content = [
      `#${product.id} · SKU ${product.sku}`,
      ...problems.map((problem) => `• ${PROBLEM_TEXT[problem]}`),
    ].join('\n');
    if (!alert)
      await AdminAlertModel.create({ dedupeKey, kind: 'catalog_issue', orderId: null, title, content, status: 'open' });
    else if (alert.content !== content || alert.title !== title)
      await alert.update({ title, content, status: 'open', resolvedByUserId: null });
  }
}
