import { Skeleton } from '@mu/ui';

const LINES = ['w-full', 'w-11/12', 'w-10/12', 'w-full', 'w-9/12'] as const;

/** The dashboard before its first answer: the same cards in the same places. */
export const DashboardSkeleton = () => (
  <div aria-hidden="true" className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-3">
        <Skeleton tone="mist" shape="pill" className="h-9 w-80 max-w-full" />
        <Skeleton tone="mist" shape="pill" className="h-3.5 w-60" />
      </div>
      <div className="flex gap-2.5">
        <Skeleton tone="mist" shape="pill" className="h-10 w-44" />
        <Skeleton tone="mist" shape="pill" className="h-10 w-32" />
      </div>
    </div>
    <Skeleton tone="mist" shape="pill" className="h-10 w-full max-w-2xl" />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22.5rem)]">
      <div className="space-y-4">
        <div className="space-y-6 rounded-mist bg-mist-card p-6">
          <div className="flex flex-wrap items-center gap-8">
            <Skeleton tone="mist" shape="pill" className="h-12 w-72 max-w-full" />
            <Skeleton tone="mist" shape="pill" className="h-7 w-36" />
            <Skeleton tone="mist" shape="pill" className="h-7 w-36" />
          </div>
          <div className="flex h-72 flex-col justify-between border-t border-mist-line pt-6">
            {LINES.map((width, index) => (
              <Skeleton key={index} tone="mist" shape="pill" className={`h-2.5 ${width}`} />
            ))}
          </div>
        </div>
        <div className="grid gap-6 rounded-mist bg-mist-card p-6 sm:grid-cols-3">
          {LINES.slice(0, 3).map((_, index) => (
            <div key={index} className="space-y-3">
              <Skeleton tone="mist" shape="pill" className="h-3.5 w-24" />
              <Skeleton tone="mist" shape="pill" className="h-7 w-36 max-w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-4">
        <div className="space-y-6 rounded-mist bg-night p-5">
          <Skeleton tone="night" shape="pill" className="h-5 w-36" />
          <Skeleton tone="night" shape="pill" className="h-4 w-full" />
          <Skeleton tone="night" shape="pill" className="h-4 w-full" />
        </div>
        {LINES.map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton tone="mist" className="size-10 rounded-xl" />
            <Skeleton tone="mist" shape="pill" className="h-3.5 flex-1" />
          </div>
        ))}
      </div>
    </div>
  </div>
);
