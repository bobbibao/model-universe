'use client';

import { Button, cn, Icon, IconButton, type IconName, Spinner } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useEffect, useRef } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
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
  { key: 'find', iconName: 'search' },
  { key: 'orders', iconName: 'orders' },
  { key: 'draft', iconName: 'edit' },
] as const satisfies readonly { readonly key: string; readonly iconName: IconName }[];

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
    <div className="py-4 text-center">
      <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
        <Icon name="spark" size={22} />
      </span>
      <h2 className="mt-3 text-title-sm font-semibold text-navy-950">{t('welcome')}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{t('welcomeNote')}</p>
      <div className="mx-auto mt-5 grid max-w-md grid-cols-1 gap-2">
        {STARTERS.map(({ key, iconName }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onChoose(t(`starters.${key}.question`));
            }}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-ivory-line bg-surface px-4 text-left text-sm font-medium text-ink transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <Icon name={iconName} size={18} className="shrink-0 text-brand" />
            {t(`starters.${key}.title`)}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">{t('example')}</p>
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
    <div className="text-sm text-muted">
      <p role="status" className="flex items-center gap-2 font-medium text-ink">
        <Spinner size="sm" isDecorative />
        {now}…
      </p>
      {read.size > 0 ? (
        <ul className="mt-1.5 space-y-1 pl-6">
          {[...read].map((text) => (
            <li key={text} className="flex items-center gap-1.5">
              <Icon name="check" size={14} className="text-brand" />
              {text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

const Sources = ({ sources }: Pick<AssistantReply, 'sources'>) => {
  const t = useTranslations('assistant');
  if (sources.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
      {t('sources')}
      {sources.map(({ label, path }) => (
        <Link key={`${path} ${label}`} href={path} className="inline-flex min-h-11 items-center text-brand underline">
          {label}
        </Link>
      ))}
    </p>
  );
};

const Composer = () => {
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
    void send();
  };

  return (
    <form onSubmit={submit} className="shrink-0 border-t border-ivory-line bg-surface p-3 sm:p-4">
      <div className="flex items-end gap-2">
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
          className="min-h-14 flex-1 resize-none rounded-control border border-stroke bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-brand sm:text-sm"
        />
        <IconButton
          type="submit"
          variant="primary"
          aria-label={t('send')}
          disabled={isAnswering || question.trim() === ''}
        >
          <Icon name="arrow" size={20} />
        </IconButton>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="text-xs leading-5 text-muted">
          {t('note')}
          {account ? (
            <>
              {' '}
              {t('memoryNote')}{' '}
              <Link href="/account/assistant" className="font-semibold text-brand underline underline-offset-2">
                {t('memoryLink')}
              </Link>
            </>
          ) : null}
        </p>
        {messages.length > 0 ? (
          <Button type="button" size="sm" variant="ghost" className="shrink-0" onClick={startAgain}>
            {t('startAgain')}
          </Button>
        ) : null}
      </div>
    </form>
  );
};

/** The conversation and the field for the next question; the same in the drawer and on the page. */
export const AssistantChatIsland = () => {
  const t = useTranslations('assistant');
  const problemText = useChatProblem();
  const { messages, answer, error, doneActions, setQuestion } = useAssistant();
  const log = useRef<HTMLDivElement>(null);
  const isAtEnd = useRef(true);
  const newestQuestion = messages.findLastIndex(({ role }) => role === 'user');

  useEffect(() => {
    if (isAtEnd.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, answer, error]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={log}
        onScroll={({ currentTarget: { scrollHeight, clientHeight, scrollTop } }) => {
          isAtEnd.current = scrollHeight - clientHeight - scrollTop < NEAR_END_PX;
        }}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6"
      >
        {messages.length === 0 && !answer ? <Welcome onChoose={setQuestion} /> : null}
        <div role="log" aria-label={t('conversation')} className="space-y-5">
          {messages.map(({ id, role, text, reply }, index) => (
            <article
              key={id}
              aria-label={t(role === 'user' ? 'you' : 'name')}
              className={cn(
                'space-y-3',
                role === 'user' && 'ml-auto w-fit max-w-[85%] rounded-panel bg-navy-950 px-4 py-2.5 text-white',
              )}
            >
              {role === 'user' ? (
                <p className="text-sm leading-6 wrap-anywhere whitespace-pre-line">{text}</p>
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
        {error === undefined ? null : <Problem text={problemText(error)} />}
      </div>
      <Composer />
    </div>
  );
};

const Problem = ({ text }: { readonly text: string }) => {
  const t = useTranslations('assistant');
  return (
    <Notice tone="danger">
      <p>{text}</p>
      <p className="mt-1 flex flex-wrap gap-x-4 font-semibold">
        <Link href="/cua-hang" className="inline-flex min-h-11 items-center underline">
          {t('browse')}
        </Link>
        <Link href="/contact" className="inline-flex min-h-11 items-center underline">
          {t('contactShop')}
        </Link>
      </p>
    </Notice>
  );
};
