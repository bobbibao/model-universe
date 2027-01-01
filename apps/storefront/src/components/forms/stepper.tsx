export interface IStepperProps {
  readonly steps: readonly string[];
  /** Counted from zero. */
  readonly currentStep: number;
}

/** How far a form of several steps is. */
export const Stepper = ({ steps, currentStep }: IStepperProps) => (
  <ol className="mu-stepper flex w-full flex-wrap items-center gap-y-3">
    {steps.map((label, index) => {
      const isDone = index < currentStep;
      const isCurrent = index === currentStep;
      const isLast = index === steps.length - 1;
      return (
        <li
          key={label}
          aria-current={isCurrent ? 'step' : undefined}
          className={`flex items-center ${isLast ? '' : 'flex-1'}`}
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
              isDone || isCurrent
                ? 'bg-brand text-brand-ink'
                : 'border border-stroke text-body dark:border-strokedark dark:text-bodydark'
            }`}
          >
            {isDone ? '✓' : index + 1}
          </span>
          <span
            className={`mu-stepper-label ml-2 whitespace-nowrap text-sm font-medium ${
              isCurrent ? 'text-black dark:text-white' : 'text-body dark:text-bodydark'
            }`}
          >
            {label}
          </span>
          {isLast ? null : (
            <span
              className={`mu-stepper-line mx-3 h-px min-w-6 flex-1 ${isDone ? 'bg-brand' : 'bg-stroke dark:bg-strokedark'}`}
            />
          )}
        </li>
      );
    })}
  </ol>
);
