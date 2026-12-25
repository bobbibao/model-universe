'use client';

import { useCallback, useEffect, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ConditionNode } from '../utils/trade-in';

export interface IConditionNodes {
  readonly nodes: readonly ConditionNode[];
  readonly state: 'loading' | 'failed' | 'found';
  readonly reload: () => void;
}

/** The conditions customers choose from. Without them a customer still describes the unit in their own words. */
export const useConditionNodes = (): IConditionNodes => {
  const [nodes, setNodes] = useState<readonly ConditionNode[]>([]);
  const [state, setState] = useState<IConditionNodes['state']>('loading');

  const load = useCallback(async (): Promise<void> => {
    setState('loading');
    try {
      setNodes(await answerOf(visitorApi().GET('/api/v1/condition-nodes')));
      setState('found');
    } catch {
      setState('failed');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return { nodes, state, reload: () => void load() };
};
