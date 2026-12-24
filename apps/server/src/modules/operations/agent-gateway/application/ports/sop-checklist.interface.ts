import type { ITransaction } from '#common/application/unit-of-work.interface.js';

/** The extra steps of the packing and shipping instructions; the shipping module shows them. */
export interface ISopChecklist {
  add(
    items: { readonly sopId: string; readonly texts: readonly string[]; readonly agentActionId: number },
    transaction: ITransaction,
  ): Promise<number[]>;
  /** Answers how many were still there. */
  remove(itemIds: readonly number[], transaction: ITransaction): Promise<number>;
}

export const SOP_CHECKLIST = Symbol('SOP_CHECKLIST');
