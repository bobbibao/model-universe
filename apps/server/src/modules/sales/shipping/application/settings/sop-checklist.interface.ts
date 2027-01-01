import type { ITransaction } from '#common/application/unit-of-work.interface.js';

export interface ISopSteps {
  readonly sopId: string;
  readonly texts: readonly string[];
  /** Of the agent that added them, so that they can be taken back. */
  readonly agentActionId: number;
}

/** The extra steps of the packing and shipping instructions. */
export interface ISopChecklist {
  add(steps: ISopSteps, transaction: ITransaction): Promise<number[]>;
  /** Answers how many were still there. */
  remove(itemIds: readonly number[], transaction: ITransaction): Promise<number>;
}

export const SOP_CHECKLIST = Symbol('SOP_CHECKLIST');
