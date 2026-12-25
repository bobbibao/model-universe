'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AnswerOf } from '@/lib/api-answer';
import { answerOf, visitorApi } from '@/lib/visitor-api';

const MOST = 50;

type Notice = AnswerOf<'/api/v1/notifications'>['items'][number];

/** The latest notices of these kinds; `kinds` keeps its identity between renders. The page works without them. */
export const useNoticesOf = (kinds: ReadonlySet<string>): readonly Notice[] => {
  const [notices, setNotices] = useState<readonly Notice[]>([]);
  const load = useCallback(async (): Promise<void> => {
    try {
      const query = { perPage: MOST };
      const { items } = await answerOf(visitorApi().GET('/api/v1/notifications', { params: { query } }));
      setNotices(items.filter(({ kind }) => kinds.has(kind)));
    } catch {
      setNotices([]);
    }
  }, [kinds]);
  useEffect(() => {
    void load();
  }, [load]);
  return notices;
};
