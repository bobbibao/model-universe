import { type Account, type ShopUnderTest } from '../recording/shop-under-test.ts';

export interface IScenario {
  /** Also the name of its recording. */
  readonly name: string;
  readonly visitors: readonly Account[];
  readonly run: (shop: ShopUnderTest) => Promise<void>;
}
