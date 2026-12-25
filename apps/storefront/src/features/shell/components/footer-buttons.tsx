'use client';

import { setIsAsking } from '@/features/consent/utils/consent';

export const ConsentSettings = ({ label }: { readonly label: string }) => (
  <button
    type="button"
    onClick={() => {
      setIsAsking(true);
    }}
  >
    {label}
  </button>
);

export const BackToTop = ({ label }: { readonly label: string }) => (
  <button
    type="button"
    onClick={() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }}
  >
    {label} ↑
  </button>
);
