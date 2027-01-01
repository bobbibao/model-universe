export const ASSEMBLY_STATES = ['unassembled', 'partially_assembled', 'assembled', 'painted'] as const;

/** What the customer says about the unit they bring. */
export interface ITradeInAsset {
  readonly name: string;
  readonly modelCode: string;
  readonly version: string;
  readonly assemblyState: (typeof ASSEMBLY_STATES)[number];
  readonly boxCondition: string;
  readonly accessories: string;
  readonly defects: string;
  readonly repairHistory: string;
}

/** `buyback`: the shop buys the unit. `pawn`: the shop lends money on it. */
export type TradeInService = 'buyback' | 'pawn';
