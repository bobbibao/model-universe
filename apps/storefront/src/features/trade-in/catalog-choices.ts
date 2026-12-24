import { memberPriceVnd } from '@mu/domain';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ICatalogChoice } from './islands/catalog-search.island';
import type { IUnitModel } from './trade-in';

const FOUND = 24;

export interface IModelChoice extends ICatalogChoice {
  readonly model: IUnitModel;
}

/** Models the shop knows, for what the customer has at home. */
export const searchModels = async (text: string): Promise<readonly IModelChoice[]> => {
  const query = text === '' ? {} : { q: text };
  const families = await answerOf(visitorApi().GET('/api/v1/model-families', { params: { query } }));
  return families.map(({ id, name, brandName, modelCode, scale, imageUrl }) => ({
    ...{ id, name, imageUrl, hint: [brandName, modelCode, scale].filter(Boolean).join(' · ') },
    model: { familyId: id, productId: null, name, modelCode, imageUrl },
  }));
};

export interface IItemChoice extends ICatalogChoice {
  readonly imageUrl: string;
  readonly memberPriceVnd: number;
}

/** Products of the shop itself that it can hand over now, at the price a member pays in a trade. */
export const searchItems =
  (money: (amountVnd: number) => string) =>
  async (text: string): Promise<readonly IItemChoice[]> => {
    const known = { isInStock: 'true', perPage: FOUND } as const;
    const query = text === '' ? { ...known, sort: 'best_selling' as const } : { ...known, q: text };
    const { items } = await answerOf(visitorApi().GET('/api/v1/products', { params: { query } }));
    return items
      .filter(({ partnerId }) => partnerId === null)
      .map(({ id, name, imageUrl, listPriceVnd }) => {
        const priceVnd = memberPriceVnd(listPriceVnd);
        return { id, name, imageUrl, memberPriceVnd: priceVnd, hint: money(priceVnd) };
      });
  };

/** The model of a product somebody came from. */
export const modelOfProduct = async (productId: number): Promise<IUnitModel> => {
  const params = { path: { key: String(productId) } };
  const page = await answerOf(visitorApi().GET('/api/v1/products/{key}', { params }));
  const { name, modelCode, imageUrl, modelFamilyId } = page.products.find(({ id }) => id === productId) ?? page;
  return { familyId: modelFamilyId, productId, name, modelCode, imageUrl };
};
