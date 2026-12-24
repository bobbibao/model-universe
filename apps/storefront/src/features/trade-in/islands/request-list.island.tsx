'use client';

import { Button, EmptyState } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { RequestCard, type ServiceRequests, useRequestRows } from '../components/request-card';

const SHOWN = 10;

export interface IRequestListIslandProps {
  readonly list: ServiceRequests;
  readonly onNew: () => void;
}

/** What the customer sent for one service, the newest first. */
export const RequestListIsland = ({ list, onNew }: IRequestListIslandProps) => {
  const t = useTranslations('tradeIn');
  const [shown, setShown] = useState(SHOWN);
  const rows = useRequestRows(list);

  if (rows.length === 0)
    return (
      <EmptyState
        iconName="box"
        title={t('empty')}
        description={t('emptyHint')}
        action={
          <Button type="button" onClick={onNew}>
            {t('newRequest')}
          </Button>
        }
      />
    );
  return (
    <div className="space-y-4">
      <ul className="space-y-4">
        {rows.slice(0, shown).map((row) => (
          <li key={row.id}>
            <RequestCard row={row} />
          </li>
        ))}
      </ul>
      {rows.length > shown ? (
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => {
            setShown((count) => count + SHOWN);
          }}
        >
          {t('showMore')}
        </Button>
      ) : null}
    </div>
  );
};
