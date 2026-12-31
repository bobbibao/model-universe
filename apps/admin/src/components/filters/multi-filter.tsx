import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Icon,
  type ISelectOption,
} from '@mu/ui';

interface IMultiFilterProps<TValue extends string> {
  /** What is filtered, such as "Trạng thái đơn". */
  readonly label: string;
  /** Shown while nothing is chosen. */
  readonly allLabel: string;
  readonly options: readonly (ISelectOption & { readonly value: TValue })[];
  readonly values: readonly TValue[];
  readonly onChange: (values: readonly TValue[]) => void;
}

/** A filter that takes several values at once; none means all. */
export const MultiFilter = <TValue extends string>({
  label,
  allLabel,
  options,
  values,
  onChange,
}: IMultiFilterProps<TValue>) => {
  const [first, ...others] = options.filter(({ value }) => values.includes(value)).map((option) => option.label);
  const shown = first === undefined ? allLabel : `${first}${others.length > 0 ? ` +${others.length}` : ''}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${label}: ${shown}`}
        className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-admin-line bg-surface px-3 py-2 text-left text-sm text-ink transition focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-brand sm:w-40 dark:border-form-strokedark dark:bg-form-input dark:text-white"
      >
        <span className="truncate">{shown}</span>
        <Icon name="chevron-down" size={14} className="shrink-0 text-brand dark:text-brand-glow" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={values.includes(option.value)}
            onSelect={(event) => {
              // Stays open for the next one.
              event.preventDefault();
            }}
            onCheckedChange={(isChosen) => {
              onChange(
                options
                  .map(({ value }) => value)
                  .filter((value) => (value === option.value ? isChosen : values.includes(value))),
              );
            }}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
