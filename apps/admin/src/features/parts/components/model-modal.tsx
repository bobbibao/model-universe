import type { operations } from '@mu/api-client';
import { Button, Modal, Switch, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { PicturesField } from '../../products/components/pictures-field';
import { type IPicture, uploadPictures } from '../../products/utils/pictures';
import type { PartModel } from '../utils/part';

type SaveRequest = operations['AdminPartModelsController_create_v1']['requestBody']['content']['application/json'];
type SavedModel = Omit<PartModel, 'partCount'>;

const TEXTS = [
  ['code', 'Mã mô hình', true],
  ['name', 'Tên mô hình', true],
  ['brandName', 'Thương hiệu', true],
  ['nameEn', 'Tên tiếng Anh', false],
  ['nameZh', 'Tên tiếng Trung', false],
  ['series', 'Dòng sản phẩm', false],
  ['modelVersion', 'Phiên bản', false],
  ['scale', 'Tỉ lệ', false],
] as const;
type TextKey = (typeof TEXTS)[number][0];

interface IModelModalProps {
  /** Left out for a new one. */
  readonly model?: PartModel;
  /** What somebody looked for without finding it. */
  readonly name?: string;
  readonly onClose: () => void;
  readonly onSaved: (model: SavedModel) => Promise<void> | void;
}

export const ModelModal = ({ model, name = '', onClose, onSaved }: IModelModalProps) => {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [texts, setTexts] = useState<Readonly<Record<TextKey, string>>>({
    code: model?.code ?? '',
    name: model?.name ?? name,
    brandName: model?.brandName ?? '',
    nameEn: model?.nameEn ?? '',
    nameZh: model?.nameZh ?? '',
    series: model?.series ?? '',
    modelVersion: model?.modelVersion ?? '',
    scale: model?.scale ?? '',
  });
  const [aliases, setAliases] = useState((model?.aliases ?? []).join('\n'));
  const [note, setNote] = useState(model?.note ?? '');
  const [picture, setPicture] = useState<IPicture | null>(model?.imageUrl ? { url: model.imageUrl } : null);
  const [isActive, setIsActive] = useState(model?.isActive ?? true);
  const [isChecked, setIsChecked] = useState(false);

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (TEXTS.some(([key, , isRequired]) => isRequired && !texts[key].trim())) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      const [uploaded] = picture ? await uploadPictures([picture], 'parts') : [];
      setPicture(uploaded ?? null);
      const body: SaveRequest = {
        ...{ code: texts.code.trim(), name: texts.name.trim(), brandName: texts.brandName.trim() },
        ...{ nameEn: texts.nameEn.trim() || null, nameZh: texts.nameZh.trim() || null },
        ...{ series: texts.series.trim() || null, modelVersion: texts.modelVersion.trim() || null },
        ...{ scale: texts.scale.trim() || null, note: note.trim() || null, imageUrl: uploaded?.url ?? null, isActive },
        aliases: aliases
          .split('\n')
          .map((alias) => alias.trim())
          .filter(Boolean),
      };
      const saved = bodyOf(
        model
          ? await shopApi.PUT('/api/v1/admin/part-models/{modelId}', { params: { path: { modelId: model.id } }, body })
          : await shopApi.POST('/api/v1/admin/part-models', { params: { header: headersFor(body) }, body }),
      );
      await onSaved(saved);
      notify({ tone: 'success', title: `Đã lưu ${saved.name}.` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={model ? 'Sửa mô hình tương thích' : 'Thêm mô hình tương thích'}
      description="Thêm được cả mô hình cửa hàng không bán."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Lưu mô hình
        </Button>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          // The form of the part around it is not the one to send.
          event.stopPropagation();
          void save();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXTS.map(([key, label, isRequired]) => (
            <TextField
              key={key}
              label={label}
              isRequired={isRequired}
              maxLength={key === 'code' ? 64 : key === 'scale' ? 32 : 120}
              value={texts[key]}
              error={isChecked && isRequired && !texts[key].trim() ? 'Không để trống ô này.' : undefined}
              onValueChange={(value) => {
                setTexts({ ...texts, [key]: value });
              }}
            />
          ))}
        </div>
        <TextAreaField
          label="Tên gọi khác"
          hint="Mỗi dòng một tên. Khách tìm bằng các tên này cũng ra."
          rows={3}
          value={aliases}
          onValueChange={setAliases}
        />
        <TextAreaField label="Ghi chú nội bộ" rows={2} value={note} onValueChange={setNote} />
        <PicturesField
          pictures={{ main: picture, gallery: [] }}
          hasGallery={false}
          onChange={({ main }) => {
            setPicture(main);
          }}
        />
        {model ? (
          <Switch
            label="Đang dùng"
            description="Tắt thì khách không thấy mô hình này; đồ lẻ đã gắn vẫn giữ lịch sử."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        ) : null}
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
