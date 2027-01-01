import { Skeleton } from '@mu/ui';

const LINES = ['w-full', 'w-11/12', 'w-10/12', 'w-full', 'w-9/12'] as const;

const Words = ({ className }: { readonly className: string }) => (
  <Skeleton tone="mist" shape="pill" className={className} />
);

/** The dashboard before its first answer: the same cards in the same places. */
export const DashboardSkeleton = () => (
  <div aria-hidden="true" className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-3">
        <Words className="h-9 w-80 max-w-full" />
        <Words className="h-3.5 w-60" />
      </div>
      <div className="flex gap-2.5">
        <Words className="h-10 w-44" />
        <Words className="h-10 w-32" />
      </div>
    </div>
    <Words className="h-10 w-full max-w-2xl" />
    <div className="grid gap-x-5 gap-y-4 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,20.5rem)]">
      <div className="min-w-0 space-y-4">
        <div className="space-y-2.5">
          <Words className="h-6 w-56" />
          <Words className="h-3 w-72 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {LINES.slice(0, 3).map((_, index) => (
            <div key={index} className="rounded-mist bg-mist-card p-5">
              <Skeleton tone="mist" className="size-6 rounded-lg" />
              <Words className="mt-6 h-7 w-4/5" />
              <Words className="mt-3 h-3 w-24 max-w-full" />
              <Words className="mt-4 h-4 w-2/3" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <div className="grid gap-4">
            {LINES.slice(0, 2).map((_, index) => (
              <div key={index} className="space-y-4 rounded-mist bg-mist-card p-5">
                <Words className="h-4 w-24" />
                <Words className="h-7 w-4/5" />
                <Words className="h-3 w-1/2" />
              </div>
            ))}
          </div>
          <div className="flex min-h-96 flex-col justify-between rounded-mist bg-mist-card p-6">
            <Words className="h-5 w-52 max-w-full" />
            {LINES.map((width, index) => (
              <Words key={index} className={`h-2.5 ${width}`} />
            ))}
          </div>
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
            <Words className="h-3.5 flex-1" />
          </div>
        ))}
      </div>
    </div>
  </div>
);
