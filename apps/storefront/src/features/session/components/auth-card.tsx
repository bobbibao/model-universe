import type { ReactNode } from 'react';

export const PRIMARY_BUTTON =
  'w-full rounded-[10px] bg-brand px-4 py-3.5 font-medium text-brand-ink transition hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-hover disabled:cursor-not-allowed disabled:opacity-60';

export const SECONDARY_BUTTON =
  'w-full rounded-md bg-gray px-4 py-3 font-semibold text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-store-card dark:text-store-text';

export interface IAuthCardProps {
  readonly title: string;
  readonly intro?: string | undefined;
  readonly children: ReactNode;
}

/** The centered card of the sign-in, sign-up and password pages. */
export const AuthCard = ({ title, intro, children }: IAuthCardProps) => (
  <div className="mx-auto my-8 w-full max-w-lg px-4 sm:my-16">
    <div className="rounded-[20px] border border-stroke bg-white p-6 dark:border-store-card dark:bg-store-panel sm:p-10">
      <h1 className="text-center text-3xl font-medium tracking-tight text-black dark:text-white">{title}</h1>
      {intro === undefined ? null : (
        <p className="mt-3 text-center text-sm leading-6 text-body dark:text-store-muted">{intro}</p>
      )}
      <div className="mt-8">{children}</div>
    </div>
  </div>
);
