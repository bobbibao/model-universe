/** The everyday work the agent may ask for. */
export type ShopWrite =
  | {
      readonly kind: 'adjust_inventory';
      readonly sku: string;
      readonly status: 'available' | 'quarantine' | 'donation_pending' | 'recycle';
      readonly reason: string | null;
    }
  | {
      readonly kind: 'switch_channel';
      readonly skus: readonly string[];
      readonly channel: 'web' | 'outlet';
    }
  | {
      readonly kind: 'create_task';
      readonly title: string;
      readonly assigneeRole: string;
      readonly description: string | null;
      readonly dueInDays: number | null;
    }
  | { readonly kind: 'add_checklist_items'; readonly sopId: string; readonly items: readonly string[] };

/** More products at once need a person. */
const LOW_SKUS = 20;

export const capabilityOf = ({ kind }: ShopWrite): 'inventory' | 'ops_tasks' =>
  kind === 'adjust_inventory' || kind === 'switch_channel' ? 'inventory' : 'ops_tasks';

export const isLowRiskShopWrite = (write: ShopWrite): boolean =>
  write.kind !== 'switch_channel' || write.skus.length <= LOW_SKUS;
