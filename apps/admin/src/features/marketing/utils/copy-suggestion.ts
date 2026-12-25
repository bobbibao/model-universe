import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { agentClient } from '../../agent/utils/agent-server';
import type { IDraftForm, MarketedProduct } from './draft';

const GRAPH = 'marketing_copy';
export const MAX_READ_PRODUCTS = 20;
const MAX_DESCRIPTION = 1_500;

export type CopyTexts = Pick<
  IDraftForm,
  'message' | 'headline' | 'primaryText' | 'headlines' | 'descriptions' | 'keywords' | 'adText'
>;

/** What the shop itself says about a product; the agent may claim nothing else. */
const factsOf = async ({ id }: MarketedProduct) => {
  const product = bodyOf(await shopApi.GET('/api/v1/products/{key}', { params: { path: { key: String(id) } } }));
  return {
    id,
    name: product.name,
    sku: product.sku,
    price: `${product.salePriceVnd} VND`,
    brand: product.brandName,
    description: product.description?.slice(0, MAX_DESCRIPTION),
    stock: product.stock,
    condition: product.conditionLabels.join(', '),
    assemblyState: product.assemblyState,
    boxCondition: product.boxCondition,
    includedAccessories: product.includedAccessories,
    defects: product.defects,
  };
};

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const lines = (value: unknown): string => (Array.isArray(value) ? value.map(text).filter(Boolean).join('\n') : '');

/** Asks the agent for a text. Nothing is saved; a person reads and changes it first. */
export const suggestCopy = async (
  { channel, brief, audience, tone }: IDraftForm,
  products: readonly MarketedProduct[],
): Promise<CopyTexts> => {
  const read = await Promise.all(products.slice(0, MAX_READ_PRODUCTS).map(factsOf));
  const facts =
    read.length > 0
      ? JSON.stringify(read.length === 1 ? read[0] : { products: read })
      : 'No verified product facts or promotions supplied.';
  const { thread_id: threadId } = await agentClient.threads.create({ metadata: { graph: GRAPH } });
  const state = (await agentClient.runs.wait(threadId, GRAPH, {
    input: { request: { locale: 'vi', channel, brief, audience, tone, facts } },
  })) as { readonly copy?: Readonly<Record<string, unknown>> };
  const { copy = {} } = state;
  return {
    message: text(copy.message),
    headline: text(copy.headline),
    primaryText: text(copy.primary_text),
    headlines: lines(copy.headlines),
    descriptions: lines(copy.descriptions),
    keywords: lines(copy.keywords),
    adText: text(copy.ad_text),
  };
};
