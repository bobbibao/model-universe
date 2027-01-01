import { type IScenario } from '../scenarios/scenario.interface.ts';
import { type IShopTarget, ShopUnderTest } from './shop-under-test.ts';
import { type IStep } from './step.interface.ts';

export interface IRecording {
  readonly steps: readonly IStep[];
  /** Why the scenario could not go on, when an answer lacked what the next request needs. */
  readonly stoppedBy?: string;
}

export const runScenario = async (scenario: IScenario, target: IShopTarget): Promise<IRecording> => {
  const shop = new ShopUnderTest(target);
  try {
    await shop.signIn(...scenario.visitors);
    await scenario.run(shop);
    return { steps: shop.steps };
  } catch (error) {
    return { steps: shop.steps, stoppedBy: error instanceof Error ? error.message : String(error) };
  }
};
