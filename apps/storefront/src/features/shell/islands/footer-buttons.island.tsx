'use client';

import { setIsAsking } from '@/features/consent/consent';

export const ConsentSettingsIsland = ({ label }: { readonly label: string }) => (
  <button
    type="button"
    onClick={() => {
      setIsAsking(true);
    }}
  >
    {label}
  </button>
);

export const BackToTopIsland = ({ label }: { readonly label: string }) => (
  <button
    type="button"
    onClick={() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }}
  >
    {label} ↑
  </button>
);
