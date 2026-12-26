import type { IProductCard } from '../../../../../../catalog/products/index.js';
import { productPath } from '../../../../domain/assistant/customer-path.js';
import { cardOf, compact, type KnownProduct, productFacts } from '../../../actions/agent-facts.js';
import type { AssistantLocale } from '../../assistant-texts.js';
import type { CustomerRead } from '../../customer-action.schema.js';
import type { IReading } from '../../services/customer.reader.js';

/** The products the agent sees with their facts. */
const CATALOG_SIZE = 12;
const MAX_OBSERVATIONS_LENGTH = 18_000;
const MAX_CARDS = 8;
const CARDS_WITHOUT_CHOICE = 4;
const MAX_SOURCES = 16;

/** What was read of the shop for one question. */
export class TurnFacts {
  private readonly products = new Map<number, KnownProduct>();
  private readonly sources = new Map<string, string>();
  private readonly observations: object[] = [];
  private hasOnlyPolicies = true;

  /** Nothing here changes with the stock, a price or the customer. */
  get isTimeless(): boolean {
    return this.hasOnlyPolicies;
  }

  learn(product: KnownProduct): void {
    this.hasOnlyPolicies = false;
    // The last read is the last in the catalog: the older ones leave first.
    this.products.delete(product.id);
    this.products.set(product.id, product);
    this.sources.set(productPath(product.id), product.name);
  }

  showsPage(product: KnownProduct): void {
    this.learn(product);
    this.observe({ kind: 'current_product', data: { productId: product.id } });
  }

  add(tool: CustomerRead, { data, products = [], source }: IReading): void {
    if (tool.kind !== 'store_policies') this.hasOnlyPolicies = false;
    for (const product of products) this.learn(product);
    if (source) this.sources.set(source.path, source.label);
    this.observe({ tool, data: compact(data) });
  }

  addFailure(tool: unknown, error: string): void {
    this.hasOnlyPolicies = false;
    this.observe({ tool, error });
  }

  /** What the shop said, without the filters the agent chose itself. */
  numbersFor(locale: AssistantLocale): object {
    const { observations, catalog } = this.forAgent(locale);
    return { catalog, read: observations.map((observation) => ('data' in observation ? observation.data : null)) };
  }

  forAgent(locale: AssistantLocale) {
    return {
      observations: this.observations,
      catalog: [...this.products.values()].slice(-CATALOG_SIZE).map((product) => productFacts(product, locale)),
    };
  }

  /** The products the agent chose, of those it was shown; an id it made up is left out. */
  cardsOf(ids: readonly unknown[]): IProductCard[] {
    const chosen = [...new Set(ids)].flatMap((id) => (typeof id === 'number' ? (this.products.get(id) ?? []) : []));
    return chosen.slice(0, MAX_CARDS).map(cardOf);
  }

  /** What was read, when the agent chose nothing. */
  firstCards(): IProductCard[] {
    return [...this.products.values()].slice(0, CARDS_WITHOUT_CHOICE).map(cardOf);
  }

  sourcePages(): { label: string; path: string }[] {
    return [...this.sources].slice(0, MAX_SOURCES).map(([path, label]) => ({ label, path }));
  }

  private observe(observation: object): void {
    this.observations.push(observation);
    while (this.observations.length > 1 && JSON.stringify(this.observations).length > MAX_OBSERVATIONS_LENGTH)
      this.observations.shift();
  }
}
