'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSession } from '@/features/session/components/session-provider';
import type { AnswerOf } from '@/lib/api/api-answer';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type BrowserPushState, readBrowserPush, startBrowserPush, stopBrowserPush } from '../utils/browser-push';

type Preferences = AnswerOf<'/api/v1/notifications/preferences'>;
type TopicChoice = Preferences['topics'][number];

const CHANNELS = [
  { key: 'hasInbox', text: 'inbox' },
  { key: 'hasEmail', text: 'email' },
  { key: 'hasPush', text: 'browser' },
] as const;
type Channel = (typeof CHANNELS)[number]['key'];

interface ITopicRowProps {
  readonly choice: TopicChoice;
  readonly channels: readonly (typeof CHANNELS)[number][];
  readonly isBusy: boolean;
  readonly onChange: (channel: Channel, isOn: boolean) => void;
}

const TopicRow = ({ choice, channels, isBusy, onChange }: ITopicRowProps) => {
  const t = useTranslations('notices.preferences');
  const { topic, isRequired } = choice;
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <fieldset>
        <legend className="text-xs font-semibold text-slate-800 dark:text-slate-200">{t(`topics.${topic}`)}</legend>
        <p className="mt-0.5 text-[11px] leading-5 text-slate-500">{t(`hints.${topic}`)}</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {channels.map(({ key, text }) => {
            const isFixed = key === 'hasPush' ? !choice.hasInbox : isRequired;
            return (
              <label
                key={key}
                className={`inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 ${
                  isFixed || isBusy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={choice[key]}
                  disabled={isFixed || isBusy}
                  onChange={(event) => {
                    onChange(key, event.target.checked);
                  }}
                />
                {t(`channels.${text}`)}
              </label>
            );
          })}
        </div>
      </fieldset>
    </li>
  );
};

interface IBrowserPushProps {
  readonly pushKey: string;
  readonly onProblem: (error: unknown) => void;
}

const BrowserPush = ({ pushKey, onProblem }: IBrowserPushProps) => {
  const t = useTranslations('notices.preferences');
  const [state, setState] = useState<BrowserPushState>();
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    readBrowserPush().then(setState, () => {
      setState('off');
    });
  }, []);

  const change = async (): Promise<void> => {
    setIsBusy(true);
    try {
      if (state === 'on') await stopBrowserPush();
      setState(state === 'on' ? 'off' : await startBrowserPush(pushKey));
    } catch (error) {
      onProblem(error);
      setState(await readBrowserPush().catch(() => 'off' as const));
    } finally {
      setIsBusy(false);
    }
  };

  if (state === undefined) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-strokedark">
      <p role="status" className="min-w-0 text-xs leading-5 text-slate-600 dark:text-slate-300">
        {t(`browser.${state}`)}
      </p>
      {state === 'on' || state === 'off' ? (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            void change();
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 max-[640px]:min-h-11 dark:border-strokedark dark:bg-meta-4 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          {t(state === 'on' ? 'browser.stop' : 'browser.start')}
        </button>
      ) : null}
    </div>
  );
};

const OwnNoticePreferences = () => {
  const t = useTranslations('notices.preferences');
  const problemText = useAccountProblem();
  const [preferences, setPreferences] = useState<Preferences>();
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const requestId = useRef(0);
  const isMounted = useRef(true);

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++requestId.current;
    setProblem(undefined);
    try {
      const next = await answerOf(visitorApi().GET('/api/v1/notifications/preferences'));
      if (ticket === requestId.current) setPreferences(next);
    } catch (error) {
      if (ticket === requestId.current) setProblem(problemText(error));
    }
  }, [problemText]);

  useEffect(() => {
    isMounted.current = true;
    void load();
    return () => {
      isMounted.current = false;
      requestId.current += 1;
    };
  }, [load]);

  const change = async (choice: TopicChoice, channel: Channel, isOn: boolean): Promise<void> => {
    const { topic, hasInbox, hasEmail, hasPush } = choice;
    setIsBusy(true);
    setProblem(undefined);
    try {
      const body = { topics: [{ topic, hasInbox, hasEmail, hasPush, [channel]: isOn }] };
      const next = await answerOf(visitorApi().PUT('/api/v1/notifications/preferences', { body }));
      if (isMounted.current) setPreferences(next);
    } catch (error) {
      if (isMounted.current) setProblem(problemText(error));
    } finally {
      if (isMounted.current) setIsBusy(false);
    }
  };

  const pushKey = preferences?.pushKey ?? null;
  const channels = CHANNELS.filter(({ key }) => key !== 'hasPush' || pushKey !== null);

  return (
    <aside className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-strokedark dark:bg-boxdark">
      <div className="border-b border-slate-100 pb-3 dark:border-strokedark">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('title')}</h2>
      </div>
      <div className="mt-3">
        {problem === undefined ? null : (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-rose-200 bg-rose-50/40 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-300"
          >
            <p>{problem}</p>
            {preferences ? null : (
              <button
                type="button"
                className="mt-1 font-bold text-slate-900 underline dark:text-white"
                onClick={() => {
                  void load();
                }}
              >
                {t('retry')}
              </button>
            )}
          </div>
        )}
        {!preferences && problem === undefined ? (
          <p role="status" className="py-4 text-center text-xs text-slate-500">
            …
          </p>
        ) : null}
        {pushKey === null ? null : (
          <BrowserPush
            pushKey={pushKey}
            onProblem={(error) => {
              setProblem(problemText(error));
            }}
          />
        )}
        {preferences ? (
          <ul className="divide-y divide-slate-100 dark:divide-strokedark">
            {preferences.topics.map((choice) => (
              <TopicRow
                key={choice.topic}
                choice={choice}
                channels={channels}
                isBusy={isBusy}
                onChange={(channel, isOn) => {
                  void change(choice, channel, isOn);
                }}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </aside>
  );
};

/** Which notices reach the customer, and where, styled in today's CustomerInbox sidebar card style. */
export const NoticePreferences = () => {
  const { account } = useSession();
  return account ? <OwnNoticePreferences key={account.id} /> : null;
};
