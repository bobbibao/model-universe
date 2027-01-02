import { Button, FormField, Icon, IconButton, Input, useDebouncedValue } from '@mu/ui';
import { useEffect, useState } from 'react';
import { SelectField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { COMPATIBILITY, optionsOf, type PartModel, type ShopModel } from '../utils/part';
import type { IDraftModel } from '../utils/part-draft';
import { ModelModal } from './model-modal';

const RESULTS = 10;
const STATUS_OPTIONS = optionsOf(COMPATIBILITY);

const LIST = 'max-h-64 overflow-y-auto rounded-2xl border border-mist-line';

interface IFoundModelProps {
  readonly name: string;
  readonly facts: readonly (string | null)[];
  readonly isDisabled?: boolean;
  readonly onChoose: () => void;
}

const FoundModel = ({ name, facts, isDisabled = false, onChoose }: IFoundModelProps) => (
  <li>
    <button
      type="button"
      disabled={isDisabled}
      className="flex min-h-11 w-full cursor-pointer flex-col px-4 py-2 text-left text-sm hover:bg-fill dark:hover:bg-meta-4"
      onClick={onChoose}
    >
      <span className="font-medium">{name}</span>
      <span className="text-xs text-muted dark:text-bodydark">{facts.filter(Boolean).join(' · ')}</span>
    </button>
  </li>
);

interface IFound {
  readonly known: readonly PartModel[];
  /** Of the shop's own products; those that are known already are left out. */
  readonly ofShop: readonly ShopModel[];
}

const findModels = async (q: string): Promise<IFound> => {
  const [page, models] = await Promise.all([
    shopApi.GET('/api/v1/admin/part-models', { params: { query: { q, perPage: RESULTS, isActive: 'true' } } }),
    shopApi.GET('/api/v1/admin/part-models/of-shop', { params: { query: { q } } }),
  ]);
  const { items } = bodyOf(page);
  return { known: items, ofShop: bodyOf(models).filter(({ modelId }) => !items.some(({ id }) => id === modelId)) };
};

interface IModelPickerProps {
  readonly models: readonly IDraftModel[];
  /** What the part is called, without the words of its category: the shop's models of that name come first. */
  readonly partName: string;
  readonly error?: string | undefined;
  readonly onChange: (models: readonly IDraftModel[]) => void;
}

/** The models a part fits, found by any of their names; one that is missing is added on the spot. */
export const ModelPicker = ({ models, partName, error, onChange }: IModelPickerProps) => {
  const [text, setText] = useState('');
  const wanted = useDebouncedValue(text.trim());
  const named = useDebouncedValue(partName.trim());
  const [found, setFound] = useState<IFound>();
  const [suggested, setSuggested] = useState<{ readonly name: string; readonly models: readonly ShopModel[] }>();
  const [problem, setProblem] = useState<string>();
  const [isAdding, setIsAdding] = useState(false);
  const { write, headersFor, isBusy, problem: addProblem } = useWrite();
  const isEmpty = models.length === 0;

  useEffect(() => {
    if (!wanted) return;
    let isCurrent = true;
    const search = async (): Promise<void> => {
      try {
        const next = await findModels(wanted);
        if (!isCurrent) return;
        setFound(next);
        setProblem(undefined);
      } catch (error) {
        if (isCurrent) setProblem(problemMessage(error));
      }
    };
    void search();
    return () => {
      isCurrent = false;
    };
  }, [wanted]);

  useEffect(() => {
    if (!isEmpty || !named) return;
    let isCurrent = true;
    const suggest = async (): Promise<void> => {
      try {
        const query = { partName: named };
        const next = bodyOf(await shopApi.GET('/api/v1/admin/part-models/of-shop', { params: { query } }));
        if (isCurrent) setSuggested({ name: named, models: next });
      } catch {
        // Nobody asked for it, and the search still works.
      }
    };
    void suggest();
    return () => {
      isCurrent = false;
    };
  }, [isEmpty, named]);

  const add = ({ id, code, name }: Pick<PartModel, 'id' | 'code' | 'name'>): void => {
    setText('');
    setFound(undefined);
    if (!models.some(({ modelId }) => modelId === id))
      onChange([...models, { modelId: id, code, name, status: 'confirmed', note: '' }]);
  };
  const addOfShop = async ({ modelId, ...model }: ShopModel): Promise<void> => {
    if (modelId !== null) {
      add({ ...model, id: modelId });
      return;
    }
    await write(async () => {
      const header = headersFor(model);
      add(bodyOf(await shopApi.POST('/api/v1/admin/part-models', { params: { header }, body: model })));
    });
  };
  const change = (id: number, next: Partial<IDraftModel>): void => {
    onChange(models.map((model) => (model.modelId === id ? { ...model, ...next } : model)));
  };
  const isSearching = text.trim() !== '';
  const byName = isEmpty && suggested?.name === partName.trim() ? suggested.models : [];
  const ofShop = isSearching ? (found?.ofShop ?? []) : byName;
  const isNothingFound = found?.known.length === 0 && found.ofShop.length === 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Tìm mô hình tương thích" error={problem ?? addProblem} className="min-w-0 flex-1 basis-64">
          {(attrs) => (
            <Input
              {...attrs}
              type="search"
              autoComplete="off"
              placeholder="Tên, tên gọi khác, mã hoặc thương hiệu…"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
              }}
              onKeyDown={(event) => {
                // Enter would send the form of the part around it.
                if (event.key === 'Enter') event.preventDefault();
              }}
            />
          )}
        </FormField>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setIsAdding(true);
          }}
        >
          Thêm mô hình mới
        </Button>
      </div>
      {isSearching && found && (found.known.length > 0 || isNothingFound) ? (
        <ul aria-label="Mô hình tìm thấy" className={LIST}>
          {isNothingFound ? (
            <li className="px-4 py-3 text-sm text-muted dark:text-bodydark">
              Chưa có mô hình này. Bấm “Thêm mô hình mới” để tạo.
            </li>
          ) : null}
          {found.known.map((model) => (
            <FoundModel
              key={model.id}
              name={model.name}
              facts={[model.code, model.brandName, model.series, model.scale]}
              onChoose={() => {
                add(model);
              }}
            />
          ))}
        </ul>
      ) : null}
      {ofShop.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">
            {isSearching ? 'Mô hình cửa hàng có bán' : 'Mô hình của cửa hàng hợp với tên đồ lẻ'}
          </p>
          <ul aria-label="Mô hình của cửa hàng" className={LIST}>
            {ofShop.map((model) => (
              <FoundModel
                key={`${model.code}:${model.name}`}
                name={model.name}
                facts={[model.code, model.brandName, model.scale]}
                isDisabled={isBusy}
                onChoose={() => {
                  void addOfShop(model);
                }}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {isEmpty ? (
        <p className="text-sm text-muted dark:text-bodydark">Chưa chọn mô hình nào.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {models.map(({ modelId, code, name, status, note }) => (
            <li
              key={modelId}
              className="rounded-2xl bg-mist-veil grid items-end gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <p className="min-w-0 text-sm">
                <strong className="block wrap-anywhere">{name}</strong>
                <span className="text-muted dark:text-bodydark">{code}</span>
              </p>
              <SelectField
                label="Tương thích"
                options={STATUS_OPTIONS}
                value={status}
                onValueChange={(next) => {
                  change(modelId, { status: next || 'confirmed' });
                }}
              />
              <TextField
                label={status === 'conditional' ? 'Điều kiện' : 'Ghi chú'}
                isRequired={status === 'conditional'}
                value={note}
                error={error && status === 'conditional' && !note.trim() ? error : undefined}
                onValueChange={(next) => {
                  change(modelId, { note: next });
                }}
              />
              <IconButton
                aria-label={`Bỏ ${name}`}
                onClick={() => {
                  onChange(models.filter((model) => model.modelId !== modelId));
                }}
              >
                <Icon name="trash" size={18} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {models.length > 1 ? (
        <Button
          type="button"
          variant="ghost"
          className="self-start"
          onClick={() => {
            onChange([]);
          }}
        >
          Bỏ tất cả mô hình
        </Button>
      ) : null}
      {isAdding ? (
        <ModelModal
          name={text.trim()}
          onClose={() => {
            setIsAdding(false);
          }}
          onSaved={add}
        />
      ) : null}
    </div>
  );
};
