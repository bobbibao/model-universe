import { useState } from 'react';

/** Which branches of the tree are open; they all start closed. */
export const useOpenBranches = () => {
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(new Set());
  const toggle = (id: number): void => {
    setOpenIds(
      (current) => new Set(current.has(id) ? [...current].filter((openId) => openId !== id) : [...current, id]),
    );
  };
  return { openIds, toggle };
};
