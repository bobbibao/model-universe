import { Button, FormField, Icon, IconButton, Input, useDebouncedValue } from '@mu/ui';
import { useEffect, useState } from 'react';
import { SelectField, TextField } from '../../../components/forms/fields';
import { bodyOf } from '../../../lib/api/api-answer';
import { problemMessage } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { COMPATIBILITY, optionsOf, type PartModel } from '../utils/part';
import type { IDraftModel } from '../utils/part-draft';
import { ModelModal } from './model-modal';

const RESULTS = 10;
const STATUS_OPTIONS = optionsOf(COMPATIBILITY);

interface IModelPickerProps {
  readonly models: readonly IDraftModel[];
  readonly error?: string | undefined;
  readonly onChange: (models: readonly IDraftModel[]) => void;
}

/** The models a part fits, found by any of their names; one that is missing is added on the spot. */
export const ModelPicker = ({ models, error, onChange }: IModelPickerProps) => {
  const [text, setText] = useState('');
  const wanted = useDebouncedValue(text.trim());
  const [found, setFound] = useState<readonly PartModel[]>();
  const [problem, setProblem] = useState<string>();
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    if (!wanted) return;
    let isCurrent = true;
    const search = async (): Promise<void> => {
      try {
        const query = { q: wanted, perPage: RESULTS, isActive: 'true' };
        const { items } = bodyOf(await shopApi.GET('/api/v1/admin/part-models', { params: { query } }));
        if (!isCurrent) return;
        setFound(items);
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

  const add = ({ id, code, name }: Pick<PartModel, 'id' | 'code' | 'name'>): void => {
    setText('');
    setFound(undefined);
    if (!models.some(({ modelId }) => modelId === id))
      onChange([...models, { modelId: id, code, name, status: 'confirmed', note: '' }]);
  };
  const change = (id: number, next: Partial<IDraftModel>): void => {
    onChange(models.map((model) => (model.modelId === id ? { ...model, ...next } : model)));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Tìm mô hình tương thích" error={problem} className="min-w-0 flex-1 basis-64">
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
      {text.trim() && found ? (
        <ul
          aria-label="Mô hình tìm thấy"
          className="max-h-64 overflow-y-auto rounded-control border border-ivory-line dark:border-strokedark"
        >
          {found.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted dark:text-bodydark">
              Chưa có mô hình này. Bấm “Thêm mô hình mới” để tạo.
            </li>
          ) : null}
          {found.map((model) => (
            <li key={model.id}>
              <button
                type="button"
                className="flex min-h-11 w-full cursor-pointer flex-col px-4 py-2 text-left text-sm hover:bg-fill dark:hover:bg-meta-4"
                onClick={() => {
                  add(model);
                }}
              >
                <span className="font-medium">{model.name}</span>
                <span className="text-xs text-muted dark:text-bodydark">
                  {[model.code, model.brandName, model.series, model.scale].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {models.length === 0 ? (
        <p className="text-sm text-muted dark:text-bodydark">Chưa chọn mô hình nào.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {models.map(({ modelId, code, name, status, note }) => (
            <li
              key={modelId}
              className="grid items-end gap-3 rounded-control border border-ivory-line p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] dark:border-strokedark"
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
