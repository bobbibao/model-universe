'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'next-intl';
import { useBag } from '@/features/bag/use-bag';
import { useSession } from '@/features/session/islands/session-provider.island';
import { isEnglish } from '@/i18n/config';
import { usePathname } from '@/i18n/navigation';
import { askAssistant, type AssistantReply, type IDraftAnswer, NO_ANSWER_YET } from '../assistant';

/** Longer than the server takes at most. */
const PATIENCE_MS = 200_000;
/** The server reads no more of what was said before. */
const REMEMBERED_MESSAGES = 8;

interface IChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly reply?: AssistantReply;
}

interface IConversation {
  readonly messages: readonly IChatMessage[];
  /** The answer on its way; `undefined` while the assistant waits for a question. */
  readonly answer?: IDraftAnswer | undefined;
  readonly error?: unknown;
  /** The proposals the customer confirmed. */
  readonly doneActions: ReadonlySet<string>;
}
const NEW_CONVERSATION: IConversation = { messages: [], doneActions: new Set() };

interface IAssistant extends IConversation {
  /** Whether the conversation is open beside the page. */
  readonly isPanelOpen: boolean;
  readonly setIsPanelOpen: (isOpen: boolean) => void;
  /** What stands in the field for the next question. */
  readonly question: string;
  readonly setQuestion: (question: string) => void;
  readonly send: () => Promise<void>;
  readonly startAgain: () => void;
  /** The customer confirmed a proposal and the shop did it; the assistant reads `text` with the next question. */
  readonly finishAction: (actionId: string, text: string) => void;
}

const AssistantContext = createContext<IAssistant | undefined>(undefined);

const messageOf = (role: IChatMessage['role'], text: string, reply?: AssistantReply): IChatMessage => ({
  id: crypto.randomUUID(),
  role,
  text,
  ...(reply && { reply }),
});

/** The conversation goes on from page to page. It stays in this tab, and ends when somebody signs in or out. */
export const AssistantProvider = ({ children }: { readonly children: ReactNode }) => {
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const path = usePathname();
  const { items: cart } = useBag();
  const { status, account } = useSession();
  const [conversation, setConversation] = useState(NEW_CONVERSATION);
  const [question, setQuestion] = useState('');
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const asking = useRef<AbortController>(undefined);
  const { messages } = conversation;

  const startAgain = useCallback((): void => {
    asking.current?.abort();
    asking.current = undefined;
    setConversation(NEW_CONVERSATION);
    setQuestion('');
  }, []);

  const ownerId = account?.id ?? null;
  const knownOwnerId = useRef<number | null>(undefined);
  useEffect(() => {
    if (status === 'loading') return;
    if (knownOwnerId.current !== undefined && knownOwnerId.current !== ownerId) startAgain();
    knownOwnerId.current = ownerId;
  }, [status, ownerId, startAgain]);

  useEffect(
    () => () => {
      asking.current?.abort();
    },
    [],
  );

  const send = useCallback(async (): Promise<void> => {
    const message = question.trim();
    if (message === '' || asking.current) return;
    const controller = new AbortController();
    asking.current = controller;
    const update = (change: (current: IConversation) => IConversation): void => {
      // An answer to a conversation that was cleared belongs nowhere.
      if (asking.current === controller) setConversation(change);
    };
    const asked = messageOf('user', message);
    setQuestion('');
    setConversation((current) => ({
      ...current,
      messages: [...current.messages, asked],
      answer: NO_ANSWER_YET,
      error: undefined,
    }));
    try {
      const history = messages.slice(-REMEMBERED_MESSAGES).map(({ role, text }) => ({ role, text }));
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(PATIENCE_MS)]);
      const reply = await askAssistant({ message, locale, history, path, cart }, signal, (answer) => {
        update((current) => ({ ...current, answer }));
      });
      update((current) => ({
        ...current,
        messages: [...current.messages, messageOf('assistant', reply.answer, reply)],
        answer: undefined,
      }));
    } catch (error) {
      if (asking.current !== controller) return;
      // The question goes back into its field, to be sent once more.
      update((current) => ({
        ...current,
        messages: current.messages.filter(({ id }) => id !== asked.id),
        answer: undefined,
        error,
      }));
      setQuestion((typed) => (typed === '' ? message : typed));
    } finally {
      if (asking.current === controller) asking.current = undefined;
    }
  }, [question, messages, locale, path, cart]);

  const finishAction = useCallback((actionId: string, text: string): void => {
    setConversation((current) => ({
      ...current,
      messages: [...current.messages, messageOf('assistant', text)],
      doneActions: new Set([...current.doneActions, actionId]),
    }));
  }, []);

  const assistant = useMemo(
    () => ({ ...conversation, isPanelOpen, setIsPanelOpen, question, setQuestion, send, startAgain, finishAction }),
    [conversation, isPanelOpen, question, send, startAgain, finishAction],
  );
  return <AssistantContext value={assistant}>{children}</AssistantContext>;
};

export const useOptionalAssistant = (): IAssistant | undefined => useContext(AssistantContext);

export const useAssistant = (): IAssistant => {
  const assistant = useContext(AssistantContext);
  if (!assistant) throw new Error('AssistantProvider is missing.');
  return assistant;
};
