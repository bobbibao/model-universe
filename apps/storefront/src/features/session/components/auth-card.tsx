import type { ReactNode } from 'react';

export interface IAuthCardProps {
  readonly title: string;
  readonly intro?: string | undefined;
  readonly children: ReactNode;
}

/** The centered card of the sign-in, sign-up and password pages. */
export const AuthCard = ({ title, intro, children }: IAuthCardProps) => (
  <div className="mu-wrap py-8 sm:py-14">
    <div className="mx-auto w-full max-w-lg rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm sm:p-10">
      <h1 className="text-center text-title-md font-semibold tracking-tight text-navy-950">{title}</h1>
      {intro === undefined ? null : <p className="mt-3 text-center text-sm leading-6 text-muted">{intro}</p>}
      <div className="mt-8">{children}</div>
    </div>
  </div>
);
