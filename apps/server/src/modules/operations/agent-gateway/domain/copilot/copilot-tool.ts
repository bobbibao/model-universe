import type { IPlannedAction } from '../actions/planned-action.js';

interface ICopilotTool {
  /** `{ref}` stands for the argument `ref` of the call. */
  readonly endpoint: string;
  readonly editableFields: readonly string[];
  /** Never waits for a person and needs no grant. */
  readonly isProtective: boolean;
}

const write = (endpoint: string, editableFields: readonly string[] = []): ICopilotTool => ({
  endpoint,
  editableFields,
  isProtective: false,
});
const protective = (endpoint: string): ICopilotTool => ({ endpoint, editableFields: [], isProtective: true });

/**
 * What the copilot can write; packages/contracts/test-vectors/copilot/write-tools.json holds the agent to the same.
 * None is of high risk: no discount of a category and no new ad.
 */
export const COPILOT_TOOLS: ReadonlyMap<string, ICopilotTool> = new Map([
  ['apply_discount', write('pricing/discounts', ['percent', 'duration_days'])],
  ['adjust_inventory', write('inventory/adjustments')],
  ['switch_channel', write('channels/switch')],
  ['create_task', write('tasks', ['title', 'description', 'due_in_days'])],
  ['update_sop_checklist', write('sop/checklists', ['add_items'])],
  ['create_coupon', write('promotions/coupons', ['title', 'percent', 'duration_days', 'min_order_vnd', 'usage_limit'])],
  ['end_promotion', protective('promotions/{ref}/end')],
  ['create_post', write('marketing/posts', ['message', 'scheduled_at'])],
  ['activate_ad', write('marketing/ads/{ref}/activate')],
  ['pause_ad', protective('marketing/ads/{ref}/pause')],
  ['set_ad_budget', write('marketing/ads/{ref}/budget', ['daily_budget_vnd'])],
]);

export interface IToolCall {
  readonly id: string;
  readonly name: string;
  readonly args: Readonly<Record<string, unknown>>;
}

/** The request a call becomes: the ref fills the address, what is not null is the body. `null` for any other tool. */
export const plannedActionOf = (threadId: string, { id, name, args }: IToolCall): IPlannedAction | null => {
  const tool = COPILOT_TOOLS.get(name);
  if (!tool) return null;
  const hasRef = tool.endpoint.includes('{ref}');
  const { ref } = args;
  return {
    actionId: id,
    endpoint: tool.endpoint.replace('{ref}', typeof ref === 'string' ? ref : ''),
    body: Object.fromEntries(
      Object.entries(args).filter(([name, value]) => !(hasRef && name === 'ref') && value !== null),
    ),
    idempotencyKey: `${threadId}:${id}`,
    editableFields: tool.editableFields,
  };
};
