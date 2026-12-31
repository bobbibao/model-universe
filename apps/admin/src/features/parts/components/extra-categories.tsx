import { Checkbox } from '@mu/ui';
import { categoryOptions, type PartCategory } from '../utils/part';

interface IExtraCategoriesProps {
  readonly categories: readonly PartCategory[];
  readonly mainId: string;
  readonly chosenIds: readonly number[];
  readonly onChange: (ids: readonly number[]) => void;
}

/** A part is found in each of them. */
export const ExtraCategories = ({ categories, mainId, chosenIds, onChange }: IExtraCategoriesProps) => (
  <details className="rounded-control border border-ivory-line px-4 dark:border-strokedark">
    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
      Danh mục khác ({chosenIds.length})
    </summary>
    <fieldset className="grid max-h-72 gap-2 overflow-y-auto pb-4 sm:grid-cols-2">
      <legend className="sr-only">Danh mục khác</legend>
      {categoryOptions(categories, chosenIds)
        .filter(({ value }) => value !== mainId)
        .map(({ value, label }) => {
          const id = Number(value);
          return (
            <Checkbox
              key={value}
              label={label}
              checked={chosenIds.includes(id)}
              onCheckedChange={(checked) => {
                onChange([...chosenIds.filter((chosen) => chosen !== id), ...(checked === true ? [id] : [])]);
              }}
            />
          );
        })}
    </fieldset>
  </details>
);
