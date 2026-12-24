'use client';

import { Button, EmptyState, Input, Skeleton, Tabs } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type IRequestRow, RequestCard, useRequestRows } from '../components/request-card';
import { type BuybackSummary, isTrade, type PawnSummary } from '../trade-in';

const SHOWN = 9;
const FILTERS = ['all', 'yourTurn', 'shopTurn', 'over'] as const;
type Filter = (typeof FILTERS)[number];

/** Nothing more happens with these. */
const OVER: ReadonlySet<IRequestRow['status']> = new Set([
  ...(['completed', 'cancelled'] satisfies BuybackSummary['status'][]),
  ...(['repaid', 'returned', 'disposed'] satisfies PawnSummary['status'][]),
]);

const filterOf = ({ status, isYourTurn }: IRequestRow): Filter => {
  if (OVER.has(status)) return 'over';
  return isYourTurn ? 'yourTurn' : 'shopTurn';
};

interface IRequests {
  readonly buybacks: readonly BuybackSummary[];
  readonly pawns: readonly PawnSummary[];
}

const RequestSearch = ({ buybacks, pawns }: IRequests) => {
  const t = useTranslations('tradeIn');
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(SHOWN);
  const rows = [
    ...useRequestRows({ service: 'sell', requests: buybacks.filter((request) => !isTrade(request)) }),
    ...useRequestRows({ service: 'trade', requests: buybacks.filter(isTrade) }),
    ...useRequestRows({ service: 'pawn', requests: pawns }),
  ].toSorted((one, other) => other.createdAt.localeCompare(one.createdAt));

  if (rows.length === 0)
    return (
      <EmptyState
        iconName="box"
        title={t('empty')}
        description={t('emptyHint')}
        action={
          <Button asChild>
            <Link href="/services/sell">{t('newRequest')}</Link>
          </Button>
        }
      />
    );
  const wanted = text.trim().toLowerCase();
  const found = rows.filter(({ name, code }) => `${code} ${name}`.toLowerCase().includes(wanted));
  const ofFilter = (chosen: Filter) => found.filter((row) => chosen === 'all' || filterOf(row) === chosen);
  const shown = ofFilter(filter);

  const list = (
    <>
      {shown.length === 0 ? (
        <p role="status" className="text-sm text-muted">
          {t('all.nothingFound')}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shown.slice(0, limit).map((row) => (
            <li key={`${row.service} ${String(row.id)}`}>
              <RequestCard row={row} label={t(`service.${row.service}`)} />
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit ? (
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => {
            setLimit((count) => count + SHOWN);
          }}
        >
          {t('showMore')}
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="space-y-5">
      <Input
        type="search"
        value={text}
        aria-label={t('all.search')}
        placeholder={t('all.search')}
        onChange={(event) => {
          setText(event.target.value);
          setLimit(SHOWN);
        }}
      />
      <Tabs
        variant="pill"
        listLabel={t('all.filters')}
        value={filter}
        onValueChange={(value) => {
          setFilter(FILTERS.find((key) => key === value) ?? 'all');
          setLimit(SHOWN);
        }}
        items={FILTERS.map((key) => ({
          value: key,
          label: `${t(`all.${key}`)} (${String(ofFilter(key).length)})`,
          content: list,
        }))}
        className="max-w-full"
        panelClassName="mt-5 space-y-5"
      />
    </div>
  );
};

const AllRequests = () => {
  const t = useTranslations('tradeIn');
  const [requests, setRequests] = useState<IRequests>();
  const [error, setError] = useState<unknown>();
  const problem = useShownProblem(error);

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      const api = visitorApi();
      const [buybacks, pawns] = await Promise.all([
        answerOf(api.GET('/api/v1/buyback')),
        answerOf(api.GET('/api/v1/pawn')),
      ]);
      setRequests({ buybacks, pawns });
    } catch (failure) {
      setError(failure);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (requests) return <RequestSearch {...requests} />;
  if (problem === undefined)
    return (
      <div role="status">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-64 rounded-panel" />
      </div>
    );
  return (
    <Notice tone="danger">
      <p>{problem}</p>
      <Button type="button" variant="secondary" className="mt-3" onClick={() => void load()}>
        {t('retry')}
      </Button>
    </Notice>
  );
};

/** Everything the customer offered to the shop: sold, traded or pawned. */
export const AllRequestsIsland = () => {
  const t = useTranslations('tradeIn');
  return (
    <AccountGateIsland guestIntro={t('all.guest')}>
      <AllRequests />
    </AccountGateIsland>
  );
};
