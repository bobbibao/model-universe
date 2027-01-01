'use client';

import { LineIcon } from '@/components/icons/line-icon';
import { MascotFace } from '@/components/brand/mascot-face';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { Link } from '@/i18n/navigation';
import { ApiProblem } from '@/lib/api/visitor-api';
import { AssistantFailure, type AssistantReply, type IDraftAnswer } from '../utils/assistant';
import { AssistantAnswer } from './assistant-answer';
import { ActionCard } from './action-card';
import { AssistantProducts } from './assistant-products';
import { useAssistant } from './assistant-provider';

const QUESTION_MAX = 3000;
/** As long as the reader is this close to the end, new words scroll into view. */
const NEAR_END_PX = 90;
const STARTERS = [
  { icon: 'search', title: 'findTitle', prompt: 'findPrompt' },
  { icon: 'orders', title: 'ordersTitle', prompt: 'ordersPrompt' },
  { icon: 'edit', title: 'draftTitle', prompt: 'draftPrompt' },
] as const;

const useChatProblem = (): ((error: unknown) => string) => {
  const t = useTranslations('assistant');
  const problemText = useAccountProblem();
  return (error) => {
    const isLate =
      (error instanceof DOMException && error.name === 'TimeoutError') ||
      (error instanceof AssistantFailure && error.reason === 'ASSISTANT_TIMED_OUT');
    if (isLate) return t('timeout');
    return error instanceof ApiProblem ? problemText(error) : t('unavailable');
  };
};

const Welcome = ({ onChoose }: { readonly onChoose: (question: string) => void }) => {
  const t = useTranslations('assistant');
  return (
    <div className="agent-welcome">
      <h2>{t('welcomeTitle')}</h2>
      <p>{t('welcomeNote')}</p>
      <div className="agent-starters">
        {STARTERS.map(({ icon, title, prompt }) => (
          <button
            key={title}
            type="button"
            onClick={() => {
              onChoose(t(prompt));
            }}
          >
            <LineIcon name={icon} size={17} />
            <strong>{t(title)}</strong>
          </button>
        ))}
      </div>
      <p className="agent-welcome-note">{t('welcomeExample')}</p>
    </div>
  );
};

/** What the assistant does now, and what it has read for this answer. */
const Progress = ({ steps }: Pick<IDraftAnswer, 'steps'>) => {
  const t = useTranslations('assistant');
  const textOf = ({ step, kind }: IDraftAnswer['steps'][number]): string => {
    if (step !== 'read') return t(`progress.${step}`);
    return t(kind !== undefined && t.has(`progress.read.${kind}`) ? `progress.read.${kind}` : 'progress.read.other');
  };
  const last = steps.at(-1);
  const now = last ? textOf(last) : undefined;
  const read = new Set(steps.filter(({ step }) => step === 'read').map(textOf));
  if (now !== undefined) read.delete(now);

  return (
    <div className="agent-thinking" role="status">
      <span className="agent-thinking-dots" aria-hidden="true">
        ● ● ●
      </span>
      <strong>{now === undefined ? t('thinking') : `${now}…`}</strong>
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
    <details className="agent-sources">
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
          {t('contact')}
        </Link>
      </div>
    </div>
  );
};

const Composer = ({ onSend }: { readonly onSend: () => void }) => {
  const t = useTranslations('assistant');
  const { messages, answer, question, setQuestion, send, startAgain } = useAssistant();
  const field = useRef<HTMLTextAreaElement>(null);
  const isAnswering = answer !== undefined;
  const hasQuestion = question !== '';
  const [isAsking, setIsAsking] = useState(false);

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
      {messages.length === 0 ? null : (
        <div className="agent-composer-tools">
          <button
            type="button"
            className="agent-text-button"
            disabled={isAnswering}
            onClick={() => {
              setIsAsking(true);
            }}
          >
            {t('newChat')}
          </button>
        </div>
      )}
      {isAsking ? (
        <div className="agent-reset-confirm">
          <span>{t('clearQuestion')}</span>
          <button
            type="button"
            onClick={() => {
              startAgain();
              setIsAsking(false);
            }}
          >
            {t('clearChat')}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAsking(false);
            }}
          >
            {t('keepChat')}
          </button>
        </div>
      ) : null}
      <form onSubmit={submit} className="agent-input-wrap">
        <textarea
          ref={field}
          aria-label={t('messageLabel')}
          placeholder={t('messagePlaceholder')}
          rows={1}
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
          aria-label={t('sendMessage')}
          disabled={isAnswering || question.trim() === ''}
        >
          <LineIcon name="arrow" size={18} />
        </button>
      </form>
      <p className="agent-composer-note">{t('composerNote')}</p>
    </div>
  );
};

export interface IAssistantChatProps {
  readonly isFull?: boolean;
}

/** The conversation and the field for the next question. */
export const AssistantChat = ({ isFull = false }: IAssistantChatProps) => {
  const t = useTranslations('assistant');
  const problemText = useChatProblem();
  const { messages, answer, error, doneActions, setQuestion, send } = useAssistant();
  const log = useRef<HTMLDivElement>(null);
  const [isFollowing, setIsFollowing] = useState(true);
  const newestQuestion = messages.findLastIndex(({ role }) => role === 'user');

  useEffect(() => {
    // The welcome is read from its start.
    const hasBegun = messages.length > 0 || answer !== undefined || error !== undefined;
    if (isFollowing && hasBegun && log.current) log.current.scrollTop = log.current.scrollHeight;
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
          aria-label={t('conversationLabel')}
          aria-live="polite"
          aria-relevant="additions"
        >
          {messages.map(({ id, role, text, reply }, index) => (
            <article key={id} className={`agent-message agent-message-${role}`}>
              <div className="agent-message-label">
                {role === 'user' ? (
                  t('you')
                ) : (
                  <>
                    <MascotFace size={24} />
                    {t('name')}
                  </>
                )}
              </div>
              <AssistantAnswer text={text} />
              {reply ? (
                <>
                  <AssistantProducts products={reply.products} />
                  <Sources sources={reply.sources} />
                  {reply.actions.map((action, at) => {
                    const actionId = `${id} ${String(at)}`;
                    return (
                      <ActionCard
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
          <>
            {answer.text === '' && answer.products.length === 0 ? null : (
              <article className="agent-message agent-message-assistant">
                <div className="agent-message-label">
                  <MascotFace size={24} />
                  {t('name')}
                </div>
                {answer.text === '' ? null : <AssistantAnswer text={answer.text} />}
                <AssistantProducts products={answer.products} />
              </article>
            )}
            <Progress steps={answer.steps} />
          </>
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
