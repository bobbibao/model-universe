'use client';

import { Button, Skeleton, Tabs } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { Notice } from '@/features/session/components/notice';
import { idParam } from '@/lib/search-params';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { isTrade, type TradeInService } from '../trade-in';
import type { ServiceRequests } from '../components/request-card';
import { BuybackDetailIsland } from './buyback-detail.island';
import { NewRequestIsland } from './new-request.island';
import { PawnDetailIsland } from './pawn-detail.island';
import { RequestListIsland } from './request-list.island';

const requestsOf = async (service: TradeInService): Promise<ServiceRequests> => {
  if (service === 'pawn') return { service, requests: await answerOf(visitorApi().GET('/api/v1/pawn')) };
  const requests = await answerOf(visitorApi().GET('/api/v1/buyback'));
  return { service, requests: requests.filter((request) => isTrade(request) === (service === 'trade')) };
};

type Tab = 'requests' | 'new';

interface IWorkspaceProps {
  readonly service: TradeInService;
  readonly productId: number | null;
}

const Workspace = ({ service, productId }: IWorkspaceProps) => {
  const t = useTranslations('tradeIn');
  const [list, setList] = useState<ServiceRequests>();
  const [error, setError] = useState<unknown>();
  const [chosenTab, setChosenTab] = useState<Tab | undefined>(productId === null ? undefined : 'new');
  const problem = useShownProblem(error);

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      setList(await requestsOf(service));
    } catch (failure) {
      setError(failure);
    }
  }, [service]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!list && problem === undefined)
    return (
      <div role="status">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-64 rounded-panel" />
      </div>
    );
  const count = list?.requests.length ?? 0;
  const tab: Tab = chosenTab ?? (count > 0 ? 'requests' : 'new');

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        setChosenTab(value === 'new' ? 'new' : 'requests');
      }}
      listLabel={t(`service.${service}`)}
      items={[
        {
          value: 'requests',
          label: t('yourRequests', { count }),
          content: list ? (
            <RequestListIsland
              list={list}
              onNew={() => {
                setChosenTab('new');
              }}
            />
          ) : (
            <Notice tone="danger">
              <p>{problem}</p>
              <Button type="button" variant="secondary" className="mt-3" onClick={() => void load()}>
                {t('retry')}
              </Button>
            </Notice>
          ),
        },
        {
          value: 'new',
          label: t('newRequest'),
          content: (
            <NewRequestIsland
              service={service}
              productId={productId}
              onSent={(isAll) => {
                void load();
                if (isAll) setChosenTab('requests');
              }}
            />
          ),
        },
      ]}
      shouldKeepMounted
    />
  );
};

export interface ITradeInWorkspaceIslandProps {
  readonly service: TradeInService;
}

/** `?yeucau=` opens one request, as in the links of today's shop; `?mau=` starts with a product. */
export const TradeInWorkspaceIsland = ({ service }: ITradeInWorkspaceIslandProps) => {
  const t = useTranslations('tradeIn');
  const search = useSearchParams();
  const requestId = idParam(search.get('yeucau') ?? undefined);

  if (requestId === null)
    return (
      <AccountGateIsland guestIntro={t(`guest.${service}`)}>
        <Workspace service={service} productId={idParam(search.get('mau') ?? undefined)} />
      </AccountGateIsland>
    );
  return (
    <AccountGateIsland guestIntro={t(`guest.${service}`)}>
      {service === 'pawn' ? (
        <PawnDetailIsland key={requestId} requestId={requestId} />
      ) : (
        <BuybackDetailIsland key={requestId} service={service} requestId={requestId} />
      )}
    </AccountGateIsland>
  );
};
