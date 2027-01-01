import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { ConditionNode } from '../utils/trade-in';

export interface IConditionNodes {
  readonly nodes: readonly ConditionNode[];
  readonly state: 'loading' | 'failed' | 'found';
  readonly error?: string | undefined;
  readonly reload: () => void;
}

/** The conditions customers choose from. Without them a customer still describes the unit in their own words. */
export const useConditionNodes = (): IConditionNodes => {
  const problemText = useAccountProblem();
  const [nodes, setNodes] = useState<readonly ConditionNode[]>([]);
  const [state, setState] = useState<IConditionNodes['state']>('loading');
  const [error, setError] = useState<string>();

  const load = useCallback(async (): Promise<void> => {
    setState('loading');
    setError(undefined);
    try {
      setNodes(await answerOf(visitorApi().GET('/api/v1/condition-nodes')));
      setState('found');
    } catch (caught) {
      setError(problemText(caught));
      setState('failed');
    }
  }, [problemText]);
  useEffect(() => {
    void load();
  }, [load]);

  return { nodes, state, error, reload: () => void load() };
};
