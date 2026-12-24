'use client';

import { useEffect, useState } from 'react';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { ConditionNode } from './trade-in';

/** The conditions customers choose from. Without them a customer still describes the unit in their own words. */
export const useConditionNodes = (): readonly ConditionNode[] => {
  const [nodes, setNodes] = useState<readonly ConditionNode[]>([]);

  useEffect(() => {
    let isCurrent = true;
    answerOf(visitorApi().GET('/api/v1/condition-nodes')).then(
      (found) => {
        if (isCurrent) setNodes(found);
      },
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, []);

  return nodes;
};
