import type { ThreadStatus } from '@langchain/langgraph-sdk';
import { redirect } from 'react-router';
import { COPILOT_GRAPH } from './copilot';
import { agentClient } from './agent-server';

export type ProposalStage = 'new' | 'investigating' | 'reviewing' | 'acting' | 'measuring' | 'learning' | 'closed';
export type ProposalOutcome =
  'measured' | 'rejected' | 'expired' | 'failed' | 'blocked' | 'no_viable_option' | 'shadow' | 'do_nothing';
export type RiskTier = 'protective' | 'low' | 'medium' | 'high' | 'blocked';
export type Verdict = 'success' | 'positive' | 'inconclusive' | 'negative';

// The names in what follows are those of the Agent Server, which answers with the state of its graph.

export interface IPlannedAction {
  readonly action_id: string;
  readonly type: string;
  readonly body: Readonly<Record<string, unknown>>;
  readonly description: string;
  readonly editable_fields: readonly string[];
}

interface IRange {
  readonly p10: number;
  readonly p50: number;
  readonly p90: number;
}

/** An option is estimated by what it brings back, by what it earns, or not at all. */
export interface IEstimate {
  readonly recovery_vnd?: number;
  readonly cost_vnd?: number;
  readonly waste_reduction_vnd?: number;
  readonly profit_vnd?: IRange;
  readonly spend_vnd?: number;
  readonly discount_cost_vnd?: number;
  readonly confidence?: number;
}

export interface IProposalOption {
  readonly option_id: string;
  readonly title: string;
  readonly rationale: string;
  readonly estimate: IEstimate;
  readonly tier: RiskTier;
  /** What its ads and discounts can cost together. */
  readonly total_vnd?: number;
  /** The copy did not pass the check of the brand. */
  readonly needs_human?: boolean;
  readonly brand?: {
    readonly lint?: readonly string[];
    readonly scores?: readonly { readonly criterion: string; readonly score: number }[];
  };
  readonly actions: readonly IPlannedAction[];
  readonly violations?: readonly string[];
}

interface IAnalysis {
  readonly summary: string;
  readonly causes: readonly { readonly text: string; readonly confidence: number }[];
  readonly sop_refs: readonly string[];
}

/** What a person is asked. */
export interface IProposalReview extends IAnalysis {
  readonly type: 'proposal_review';
  readonly options: readonly IProposalOption[];
  readonly recommended_option_id: string;
  readonly allowed_decisions: readonly string[];
  readonly expires_at: string | null;
  /** Why the last decision did not work out. */
  readonly error: string | null;
}

export interface IProposalDecision {
  readonly type: 'approve' | 'edit' | 'reject' | 'respond';
  readonly option_id?: string;
  readonly args?: Readonly<Record<string, unknown>>;
  readonly note?: string;
  readonly confirm_total_vnd?: number;
}

export interface IProposalValues {
  readonly stage?: ProposalStage;
  readonly opportunity?: {
    readonly kind: string;
    readonly severity: string;
    readonly summary: string;
    readonly skus: readonly string[];
    readonly detected_at: string;
  };
  readonly proposal?: IAnalysis;
  readonly options?: readonly IProposalOption[];
  readonly recommended_option_id?: string;
  readonly decision?: {
    readonly type: string;
    readonly option_id?: string;
    readonly note?: string;
    readonly mode?: string;
  };
  readonly approved?: readonly IPlannedAction[];
  readonly steps?: readonly {
    readonly action_id: string;
    readonly type: string;
    readonly idempotency_key: string;
    readonly ok: boolean;
    readonly status_code: number | null;
    readonly detail: string;
    readonly reverted: boolean;
  }[];
  readonly followup_due_at?: string;
  readonly measurement?: {
    readonly verdict: Verdict;
    readonly summary: string;
    readonly measured_at: string;
    readonly deltas: readonly { readonly name: string; readonly improvement_pct: number }[];
  };
  readonly outcome?: ProposalOutcome;
  readonly lessons?: readonly string[];
}

export interface IProposal {
  readonly id: string;
  readonly status: ThreadStatus;
  readonly updatedAt: string;
  readonly kind: string | undefined;
  readonly title: string | undefined;
  readonly severity: string | undefined;
  readonly values: IProposalValues;
}

export interface IProposalPage {
  readonly proposal: IProposal;
  readonly review: IProposalReview | undefined;
  readonly history: readonly { readonly stage: ProposalStage; readonly at: string }[];
}

const GRAPH = 'improvement';
const LIST_LIMIT = 100;
const HISTORY_LIMIT = 50;

export const PROPOSAL_FILTERS = ['reviewing', 'active', 'closed', 'all'] as const;
export type ProposalFilter = (typeof PROPOSAL_FILTERS)[number];

export const proposalPath = (id: string): string => `/ai/threads/${id}`;

interface IThread {
  readonly thread_id: string;
  readonly status: ThreadStatus;
  readonly updated_at: string;
  readonly metadata: unknown;
}

const toProposal = (thread: IThread, values: IProposalValues): IProposal => {
  const { kind, title, severity } = (thread.metadata ?? {}) as Partial<Record<'kind' | 'title' | 'severity', string>>;
  return { id: thread.thread_id, status: thread.status, updatedAt: thread.updated_at, kind, title, severity, values };
};

const valuesOf = async (threadId: string): Promise<IProposalValues> =>
  (await agentClient.threads.getState<IProposalValues>(threadId)).values;

const isShown = ({ status, values: { stage } }: IProposal, filter: ProposalFilter): boolean => {
  if (filter === 'active') return status !== 'interrupted' && stage !== 'closed';
  return filter !== 'closed' || stage === 'closed';
};

/** The latest first. */
export const loadProposals = async (filter: ProposalFilter): Promise<readonly IProposal[]> => {
  const threads = await agentClient.threads.search<IProposalValues | undefined>({
    metadata: { graph: GRAPH },
    limit: LIST_LIMIT,
    sortBy: 'updated_at',
    sortOrder: 'desc',
    ...(filter === 'reviewing' && { status: 'interrupted' }),
    ...(filter === 'closed' && { values: { stage: 'closed' } }),
  });
  // One kind of Agent Server leaves the values out of a list and does not search in them.
  const proposals = await Promise.all(
    threads.map(async (thread) => toProposal(thread, thread.values ?? (await valuesOf(thread.thread_id)))),
  );
  return proposals.filter((proposal) => isShown(proposal, filter));
};

const isReview = (value: unknown): value is IProposalReview =>
  typeof value === 'object' && value !== null && 'type' in value && value.type === 'proposal_review';

/** When each stage began, the latest first. */
const loadHistory = async (id: string): Promise<IProposalPage['history']> => {
  const states = await agentClient.threads.getHistory<IProposalValues | undefined>(id, { limit: HISTORY_LIMIT });
  return states.flatMap(({ values, created_at: at }, index) => {
    const stage = values?.stage;
    return stage && stage !== states[index + 1]?.values?.stage ? [{ stage, at: at ?? '' }] : [];
  });
};

export const loadProposal = async (id: string): Promise<IProposalPage> => {
  const [thread, state, history] = await Promise.all([
    agentClient.threads.get(id),
    agentClient.threads.getState<IProposalValues>(id),
    // The page is of use without it.
    loadHistory(id).catch(() => []),
  ]);
  // The log leads here for every change, also for those a chat with the copilot made.
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- React Router's way to answer with another page.
  if (thread.metadata?.graph_id === COPILOT_GRAPH) throw redirect(`/ai/copilot?chat=${encodeURIComponent(id)}`);
  const review = state.tasks
    .flatMap(({ interrupts }) => interrupts)
    .map(({ value }): unknown => value)
    .find(isReview);
  return { proposal: toProposal(thread, state.values), review, history };
};

/**
 * Sends the decision and shows the state while the agent acts on it. `false`: the decision arrived, and the agent failed
 * on it.
 */
export const decide = async (
  id: string,
  decision: IProposalDecision,
  onValues: (values: IProposalValues) => void,
): Promise<boolean> => {
  const events = agentClient.runs.stream(id, GRAPH, {
    command: { resume: decision },
    streamMode: 'values',
  });
  for await (const { event, data } of events) {
    if (event === 'values') onValues(data as IProposalValues);
    if (event === 'error') return false;
  }
  return true;
};

/** Looks at the shop once, as the schedule does, and waits until it is done. */
export const detectNow = async (): Promise<void> => {
  const run = await agentClient.runs.create(null, 'monitor');
  await agentClient.runs.join(run.thread_id, run.run_id);
};
