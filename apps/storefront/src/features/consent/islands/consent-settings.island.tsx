'use client';

import { setIsAsking } from '../consent';

/** Changes the choice of the cookies at any time. */
export const ConsentSettingsIsland = ({ label }: { readonly label: string }) => (
  <button
    type="button"
    onClick={() => {
      setIsAsking(true);
    }}
    className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2.5 text-xs font-medium text-navy-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
  >
    {label}
  </button>
);
