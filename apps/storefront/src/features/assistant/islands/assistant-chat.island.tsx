'use client';

import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link } from '@/i18n/navigation';
import { AssistantFailure, type AssistantReply, type IDraftAnswer } from '../assistant';
import { AssistantAnswer } from '../components/assistant-answer';
import { ActionCardIsland } from './action-card.island';
import { AssistantProductsIsland } from './assistant-products.island';
import { useAssistant } from './assistant-provider.island';

const QUESTION_MAX = 3000;
/** As long as the reader is this close to the end, new words scroll into view. */
const NEAR_END_PX = 90;
const STARTERS = [
  { icon: '⌕', key: 'find' },
  { icon: '▤', key: 'orders' },
  { icon: '✎', key: 'draft' },
] as const;

const useChatProblem = (): ((error: unknown) => string) => {
  const t = useTranslations('assistant');
  const problemText = useAccountProblem();
  return (error) => {
    const isLate =
      (error instanceof DOMException && error.name === 'TimeoutError') ||
      (error instanceof AssistantFailure && error.reason === 'ASSISTANT_TIMED_OUT');
    if (isLate) return t('timedOut');
    return error instanceof AssistantFailure ? t('unavailable') : problemText(error);
  };
};

const Welcome = ({ onChoose }: { readonly onChoose: (question: string) => void }) => {
  const t = useTranslations('assistant');
  return (
    <div className="agent-welcome">
      <span className="agent-welcome-mark" aria-hidden="true">
        ✦
      </span>
      <span className="agent-eyebrow">{t('welcomeEyebrow')}</span>
      <h2>{t('welcome')}</h2>
      <p>{t('welcomeNote')}</p>
      <div className="agent-starters">
        {STARTERS.map(({ icon, key }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onChoose(t(`starters.${key}.question`));
            }}
          >
            <span aria-hidden="true">{icon}</span>
            <strong>{t(`starters.${key}.title`)}</strong>
            <span aria-hidden="true">↗</span>
          </button>
        ))}
      </div>
      <p className="agent-welcome-note">{t('example')}</p>
    </div>
  );
};

/** What the assistant does now, and what it has read for this answer. */
const Progress = ({ steps }: Pick<IDraftAnswer, 'steps'>) => {
  const t = useTranslations('assistant');
  const textOf = ({ step, kind }: IDraftAnswer['steps'][number]): string => {
    if (step !== 'read') return t(`steps.${step}`);
    return t(kind !== undefined && t.has(`reads.${kind}`) ? `reads.${kind}` : 'reads.other');
  };
  const last = steps.at(-1);
  const now = last ? textOf(last) : t('steps.thinking');
  const read = new Set(steps.filter(({ step }) => step === 'read').map(textOf));
  read.delete(now);

  return (
    <div className="agent-thinking" role="status">
      <span className="agent-thinking-dots" aria-hidden="true">
        ● ● ●
      </span>
      <strong>{now}…</strong>
      {read.size > 0 ? (
        <ol className="agent-steps">
          {[...read].map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ol>
      ) : (
        <small>{t('thinkingNote')}</small>
      )}
    </div>
  );
};

const Sources = ({ sources }: Pick<AssistantReply, 'sources'>) => {
  const t = useTranslations('assistant');
  if (sources.length === 0) return null;
  return (
    <details className="agent-sources" open>
      <summary>{t('sources', { count: sources.length })}</summary>
      <div>
        {sources.map(({ label, path }) => (
          <Link key={`${path} ${label}`} href={path}>
            {label} ↗
          </Link>
        ))}
      </div>
    </details>
  );
};

const Problem = ({ text, onRetry }: { readonly text: string; readonly onRetry: () => void }) => {
  const t = useTranslations('assistant');
  const { answer, setIsPanelOpen } = useAssistant();
  return (
    <div className="agent-error-box" role="alert">
      <p>{text}</p>
      <div>
        <button type="button" onClick={onRetry} disabled={answer !== undefined}>
          {t('retry')}
        </button>
        <Link
          href="/cua-hang"
          onClick={() => {
            setIsPanelOpen(false);
          }}
        >
          {t('explore')}
        </Link>
        <Link
          href="/contact"
          onClick={() => {
            setIsPanelOpen(false);
          }}
        >
          {t('contactShop')}
        </Link>
      </div>
    </div>
  );
};

const Composer = ({ onSend }: { readonly onSend: () => void }) => {
  const t = useTranslations('assistant');
  const { account } = useSession();
  const { messages, answer, question, setQuestion, send, startAgain } = useAssistant();
  const field = useRef<HTMLTextAreaElement>(null);
  const isAnswering = answer !== undefined;
  const hasQuestion = question !== '';

  // A question chosen for the customer waits in the field, to be changed or sent.
  useEffect(() => {
    if (hasQuestion) field.current?.focus();
  }, [hasQuestion]);

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    onSend();
    void send();
  };

  return (
    <div className="agent-composer">
      {messages.length > 0 ? (
        <div className="agent-composer-tools">
          <button type="button" className="agent-text-button" disabled={isAnswering} onClick={startAgain}>
            {t('startAgain')}
          </button>
        </div>
      ) : null}
      <form onSubmit={submit} className="agent-input-wrap">
        <textarea
          ref={field}
          aria-label={t('question')}
          placeholder={t('placeholder')}
          rows={2}
          maxLength={QUESTION_MAX}
          value={question}
          onChange={(event) => {
            setQuestion(event.target.value);
          }}
          onKeyDown={(event) => {
            // While a Vietnamese word is composed, Enter ends the word.
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
          }}
        />
        <button
          type="submit"
          className="agent-send"
          aria-label={t('send')}
          disabled={isAnswering || question.trim() === ''}
        >
          ↑
        </button>
      </form>
      <p className="agent-composer-note">
        {t('note')}
        {account ? (
          <>
            {' '}
            {t('memoryNote')}{' '}
            <Link href="/account/assistant" className="font-semibold underline underline-offset-2">
              {t('memoryLink')}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
};

export interface IAssistantChatIslandProps {
  readonly isFull?: boolean;
}

/** The conversation and the field for the next question; matches apps/web-ecommerce AssistantConversation.tsx. */
export const AssistantChatIsland = ({ isFull = false }: IAssistantChatIslandProps) => {
  const t = useTranslations('assistant');
  const problemText = useChatProblem();
  const { messages, answer, error, doneActions, setQuestion, send } = useAssistant();
  const log = useRef<HTMLDivElement>(null);
  const [isFollowing, setIsFollowing] = useState(true);
  const newestQuestion = messages.findLastIndex(({ role }) => role === 'user');

  useEffect(() => {
    if (isFollowing && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, answer, error, isFollowing]);

  return (
    <div className={`agent-conversation ${isFull ? 'agent-conversation-full' : ''}`.trim()}>
      <div
        ref={log}
        onScroll={({ currentTarget: { scrollHeight, clientHeight, scrollTop } }) => {
          setIsFollowing(scrollHeight - clientHeight - scrollTop < NEAR_END_PX);
        }}
        className="agent-log"
      >
        {messages.length === 0 && !answer ? <Welcome onChoose={setQuestion} /> : null}
        <div
          className="agent-messages"
          role="log"
          aria-label={t('conversation')}
          aria-live="polite"
          aria-relevant="additions"
        >
          {messages.map(({ id, role, text, reply }, index) => (
            <article
              key={id}
              aria-label={t(role === 'user' ? 'you' : 'name')}
              className={`agent-message agent-message-${role}`}
            >
              <div className="agent-message-label">{role === 'user' ? t('you') : `✦ ${t('name')}`}</div>
              {role === 'user' ? (
                <div className="agent-answer">
                  <p>{text}</p>
                </div>
              ) : (
                <AssistantAnswer text={text} />
              )}
              {reply ? (
                <>
                  <AssistantProductsIsland products={reply.products} />
                  <Sources sources={reply.sources} />
                  {reply.actions.map((action, at) => {
                    const actionId = `${id} ${String(at)}`;
                    return (
                      <ActionCardIsland
                        key={actionId}
                        {...{ actionId, action }}
                        isDone={doneActions.has(actionId)}
                        isOutdated={index < newestQuestion}
                      />
                    );
                  })}
                </>
              ) : null}
            </article>
          ))}
        </div>
        {answer ? (
          <div className="space-y-3">
            {answer.text === '' ? null : <AssistantAnswer text={answer.text} />}
            <AssistantProductsIsland products={answer.products} />
            <Progress steps={answer.steps} />
          </div>
        ) : null}
        {error === undefined ? null : (
          <Problem
            text={problemText(error)}
            onRetry={() => {
              setIsFollowing(true);
              void send();
            }}
          />
        )}
      </div>
      {isFollowing ? null : (
        <button
          type="button"
          className="agent-new-message"
          onClick={() => {
            setIsFollowing(true);
            if (log.current) log.current.scrollTop = log.current.scrollHeight;
          }}
        >
          {t('newMessages')}
        </button>
      )}
      <Composer
        onSend={() => {
          setIsFollowing(true);
        }}
      />
    </div>
  );
};
