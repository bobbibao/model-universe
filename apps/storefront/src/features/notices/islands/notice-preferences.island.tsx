'use client';

import { Button, Checkbox, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { AccountCard } from '@/features/account/components/account-card';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { Notice as Alert } from '@/features/session/components/notice';
import { useSession } from '@/features/session/islands/session-provider.island';
import type { AnswerOf } from '@/lib/api-answer';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type BrowserPushState, readBrowserPush, startBrowserPush, stopBrowserPush } from '../browser-push';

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
    <li className="py-4 first:pt-0 last:pb-0">
      <fieldset>
        <legend className="font-medium text-ink">{t(`topics.${topic}`)}</legend>
        <p className="text-sm leading-6 text-muted">{t(`hints.${topic}`)}</p>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          {channels.map(({ key, text }) => {
            const isFixed = key === 'hasPush' ? !choice.hasInbox : isRequired;
            return (
              <Checkbox
                key={key}
                label={t(`channels.${text}`)}
                checked={choice[key]}
                disabled={isFixed || isBusy}
                onCheckedChange={(checked) => {
                  onChange(key, checked === true);
                }}
              />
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
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-ivory-line pb-4">
      <p role="status" className="min-w-0 text-sm leading-6 text-ink-muted">
        {t(`browser.${state}`)}
      </p>
      {state === 'on' || state === 'off' ? (
        <Button type="button" variant="secondary" isLoading={isBusy} onClick={() => void change()}>
          {t(state === 'on' ? 'browser.stop' : 'browser.start')}
        </Button>
      ) : null}
    </div>
  );
};

/** Which notices reach the customer, and where. Those about money and contracts always do. */
export const NoticePreferencesIsland = () => {
  const t = useTranslations('notices.preferences');
  const { status } = useSession();
  const problemText = useAccountProblem();
  const [preferences, setPreferences] = useState<Preferences>();
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const isSignedIn = status === 'signed-in';

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setPreferences(await answerOf(visitorApi().GET('/api/v1/notifications/preferences')));
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [problemText]);

  useEffect(() => {
    if (isSignedIn) void load();
  }, [isSignedIn, load]);

  const change = async (choice: TopicChoice, channel: Channel, isOn: boolean): Promise<void> => {
    const { topic, hasInbox, hasEmail, hasPush } = choice;
    setIsBusy(true);
    setProblem(undefined);
    try {
      const body = { topics: [{ topic, hasInbox, hasEmail, hasPush, [channel]: isOn }] };
      setPreferences(await answerOf(visitorApi().PUT('/api/v1/notifications/preferences', { body })));
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsBusy(false);
    }
  };

  if (!isSignedIn) return null;
  const pushKey = preferences?.pushKey ?? null;
  const channels = CHANNELS.filter(({ key }) => key !== 'hasPush' || pushKey !== null);
  return (
    <div className="mt-8">
      <AccountCard title={t('title')} iconName="settings">
        {problem === undefined ? null : (
          <Alert tone="danger">
            <p>{problem}</p>
            {preferences ? null : (
              <button
                type="button"
                className="min-h-11 cursor-pointer font-semibold underline"
                onClick={() => {
                  void load();
                }}
              >
                {t('retry')}
              </button>
            )}
          </Alert>
        )}
        {!preferences && problem === undefined ? <Skeleton className="h-32 rounded-control" /> : null}
        {pushKey === null ? null : (
          <BrowserPush
            pushKey={pushKey}
            onProblem={(error) => {
              setProblem(problemText(error));
            }}
          />
        )}
        {preferences ? (
          <ul className="divide-y divide-ivory-line">
            {preferences.topics.map((choice) => (
              <TopicRow
                key={choice.topic}
                choice={choice}
                channels={channels}
                isBusy={isBusy}
                onChange={(channel, isOn) => void change(choice, channel, isOn)}
              />
            ))}
          </ul>
        ) : null}
      </AccountCard>
    </div>
  );
};
