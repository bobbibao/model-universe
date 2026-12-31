import { memberPriceVnd } from '@mu/domain';
import { shortConditionLabel } from '@/features/catalog/utils/product-card';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { ICatalogChoice } from '../components/catalog-combobox';
import type { ItemType, IUnitModel } from './trade-in';

const FOUND = 20;

export interface IModelChoice extends ICatalogChoice {
  readonly model: IUnitModel;
}

/** Models the shop knows, for what the customer has at home. */
export const searchModels = async (text: string): Promise<readonly IModelChoice[]> => {
  const query = text === '' ? {} : { q: text };
  const families = await answerOf(visitorApi().GET('/api/v1/model-families', { params: { query } }));
  return families.map(({ id, name, brandName, modelCode, imageUrl }) => ({
    ...{ id, name, imageUrl, hint: brandName },
    model: { familyId: id, productId: null, name, modelCode, imageUrl },
  }));
};

/** What the customer takes home in a trade. */
export interface IItemChoice extends ICatalogChoice {
  readonly imageUrl: string;
  readonly memberPriceVnd: number;
  /** "2hand · Thiếu súng" */
  readonly condition: string;
}

interface IShopUnit {
  readonly itemType: ItemType;
  readonly conditionLabels: readonly string[];
}

/** One unit of the shop, told apart from other units of the same model. */
const unitCondition = ({ itemType, conditionLabels }: IShopUnit, preownedLabel: string): string =>
  [itemType === 'new' ? 'New' : preownedLabel, conditionLabels.map(shortConditionLabel).join(', ')]
    .filter(Boolean)
    .join(' · ');

/** Products of the shop itself that it can hand over now, at the price a member pays in a trade. */
export const searchItems =
  (money: (amountVnd: number) => string, preownedLabel = '2hand') =>
  async (text: string): Promise<readonly IItemChoice[]> => {
    const known = { isInStock: 'true', perPage: FOUND } as const;
    const query = text === '' ? { ...known, sort: 'best_selling' as const } : { ...known, q: text };
    const { items } = await answerOf(visitorApi().GET('/api/v1/products', { params: { query } }));
    return items
      .filter(({ partnerId }) => partnerId === null)
      .map((item) => {
        const { id, name, brandName, imageUrl, listPriceVnd } = item;
        const priceVnd = memberPriceVnd(listPriceVnd);
        const condition = unitCondition(item, preownedLabel);
        const hint = `${brandName} · ${condition}`;
        return { id, name, imageUrl, condition, hint, memberPriceVnd: priceVnd, price: money(priceVnd) };
      });
  };

export interface IProductUnit {
  readonly model: IUnitModel;
  readonly itemType: ItemType;
  readonly conditionIds: readonly number[];
}

/** The model of a product somebody came from, in the condition of that product. */
export const unitOfProduct = async (productId: number): Promise<IProductUnit> => {
  const params = { path: { key: String(productId) } };
  const page = await answerOf(visitorApi().GET('/api/v1/products/{key}', { params }));
  const product = page.products.find(({ id }) => id === productId) ?? page;
  const { name, modelCode, imageUrl, modelFamilyId, itemType, conditionNodeIds } = product;
  const model = { familyId: modelFamilyId, productId, name, modelCode, imageUrl };
  return { model, itemType, conditionIds: conditionNodeIds };
};
