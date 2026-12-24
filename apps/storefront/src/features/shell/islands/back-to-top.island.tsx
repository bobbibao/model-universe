'use client';

export interface IBackToTopIslandProps {
  readonly label: string;
}

export const BackToTopIsland = ({ label }: IBackToTopIslandProps) => (
  <button
    type="button"
    onClick={() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }}
    className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2.5 text-xs font-medium text-navy-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
  >
    {label} ↑
  </button>
);
