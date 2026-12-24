import { agentClient } from './agent-server';

export const COPILOT_GRAPH = 'assistant';
const LIST_LIMIT = 100;

export interface IChat {
  readonly id: string;
  readonly updatedAt: string;
  /** The news of the day, which the agent writes by itself. */
  readonly isBriefing: boolean;
  readonly isWaiting: boolean;
}

/** The latest first. */
export const loadChats = async (): Promise<readonly IChat[]> => {
  const threads = await agentClient.threads.search({
    metadata: { graph_id: COPILOT_GRAPH },
    limit: LIST_LIMIT,
    sortBy: 'updated_at',
    sortOrder: 'desc',
    select: ['thread_id', 'updated_at', 'metadata', 'status'],
  });
  return threads.map(({ thread_id: id, updated_at: updatedAt, metadata, status }) => ({
    id,
    updatedAt,
    isBriefing: (metadata as { readonly cron?: unknown } | null)?.cron === 'daily_briefing',
    isWaiting: status === 'interrupted',
  }));
};

/** Calls the copilot waits with, one answer for each. */
export interface IToolReview {
  readonly action_requests: readonly {
    readonly name: string;
    readonly args: Readonly<Record<string, unknown>>;
    readonly description?: string;
  }[];
  readonly review_configs: readonly { readonly allowed_decisions: readonly string[] }[];
}

export type ToolDecision =
  | { readonly type: 'approve' }
  | { readonly type: 'edit'; readonly args: Readonly<Record<string, unknown>> }
  | { readonly type: 'reject'; readonly note?: string };

/** What a person may change in a call; the server refuses any other field. */
export const EDITABLE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  apply_discount: ['percent', 'duration_days'],
  create_task: ['title', 'description', 'due_in_days'],
  update_sop_checklist: ['add_items'],
  create_coupon: ['title', 'percent', 'duration_days', 'min_order_vnd', 'usage_limit'],
  create_post: ['message', 'scheduled_at'],
  set_ad_budget: ['daily_budget_vnd'],
};

const DRAFT_KEY = 'admin-copilot-draft';

/** A question that was not sent yet outlives a change of the page; it is gone with the tab. */
export const readDraft = (): string => {
  try {
    return sessionStorage.getItem(DRAFT_KEY) ?? '';
  } catch {
    return '';
  }
};

export const keepDraft = (text: string): void => {
  try {
    if (text.trim()) sessionStorage.setItem(DRAFT_KEY, text);
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // A browser that keeps nothing only loses the draft.
  }
};
