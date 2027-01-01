import type { paths } from '@mu/api-client';
import type { IBagItem } from '@/features/bag/utils/bag';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

type AssistantEvent = paths['/api/v1/assistant/chat']['post']['responses'][200]['content']['application/x-ndjson'];
type EventOf<TType extends AssistantEvent['type']> = Extract<AssistantEvent, { type: TType }>;

export type AssistantReply = EventOf<'reply'>;
type AssistantStep = EventOf<'progress'>;
export type AssistantProduct = AssistantReply['products'][number];
export type AssistantAction = AssistantReply['actions'][number];
export type ActionOf<TKind extends AssistantAction['kind']> = Extract<AssistantAction, { kind: TKind }>;

/** What the customer sees while the answer is written. */
export interface IDraftAnswer {
  readonly steps: readonly AssistantStep[];
  readonly text: string;
  readonly products: readonly AssistantProduct[];
}
export const NO_ANSWER_YET: IDraftAnswer = { steps: [], text: '', products: [] };

/** The answer broke off; `reason` is one of the refusals of the server. */
export class AssistantFailure extends Error {
  readonly reason: string | undefined;

  constructor(message: string, reason?: string) {
    super(message);
    this.name = 'AssistantFailure';
    this.reason = reason;
  }
}

/** One JSON event a line, however the network cuts them. */
async function* eventsOf(stream: ReadableStream<Uint8Array>): AsyncGenerator<AssistantEvent> {
  // Not `for await`: Safari cannot go through a stream that way.
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { value, done: isDone } = await reader.read();
      rest += decoder.decode(value, { stream: !isDone });
      const lines = rest.split('\n');
      rest = isDone ? '' : (lines.pop() ?? '');
      for (const line of lines) if (line.trim() !== '') yield JSON.parse(line) as AssistantEvent;
      if (isDone) return;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

const drafted = (draft: IDraftAnswer, event: AssistantEvent): IDraftAnswer => {
  switch (event.type) {
    case 'progress':
      return { ...draft, steps: [...draft.steps, event] };
    case 'products':
      return { ...draft, products: event.products };
    case 'answer':
      return { ...draft, text: draft.text + event.delta };
    case 'restart':
      return { ...draft, text: '', products: [] };
    default:
      return draft;
  }
};

export interface IAssistantQuestion {
  readonly message: string;
  readonly locale: 'vi' | 'en';
  /** The oldest first; the server reads the newest ones. */
  readonly history: readonly { readonly role: 'user' | 'assistant'; readonly text: string }[];
  /** The page the customer looks at, without the language. */
  readonly path: string;
  readonly cart: readonly IBagItem[];
}

/** Asks one question. `onDraft` gets the answer while it is written; the reply at the end counts instead of it. */
export const askAssistant = async (
  { history, cart, ...question }: IAssistantQuestion,
  signal: AbortSignal,
  onDraft: (draft: IDraftAnswer) => void,
): Promise<AssistantReply> => {
  const stream: ReadableStream<Uint8Array> | null = await answerOf(
    visitorApi().POST('/api/v1/assistant/chat', {
      body: { ...question, history: [...history], cart: [...cart] },
      parseAs: 'stream',
      signal,
    }),
  );
  if (!stream) throw new AssistantFailure('The assistant sent nothing.');
  let draft = NO_ANSWER_YET;
  for await (const event of eventsOf(stream)) {
    if (event.type === 'reply') return event;
    if (event.type === 'error') throw new AssistantFailure(event.error, event.reason);
    draft = drafted(draft, event);
    onDraft(draft);
  }
  throw new AssistantFailure('The answer ended without a reply.');
};
