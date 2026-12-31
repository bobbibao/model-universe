import type { operations } from '@mu/api-client';
import { Button, Modal, Switch, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { focusFirstError } from '../../../lib/focus/focus-first-error';
import { PicturesField } from '../../products/components/pictures-field';
import { type IPicture, uploadPictures } from '../../products/utils/pictures';
import { type PartCategory, pathNameOf } from '../utils/part';

type SaveRequest = operations['AdminPartCategoriesController_create_v1']['requestBody']['content']['application/json'];

/** What a category cannot be put into: itself and everything below it. */
const idsBelow = (categories: readonly PartCategory[], id: number): readonly number[] => [
  id,
  ...categories.filter(({ parentId }) => parentId === id).flatMap((child) => idsBelow(categories, child.id)),
];

interface ICategoryModalProps {
  /** Left out for a new one. */
  readonly category?: PartCategory;
  readonly parentId?: number;
  readonly categories: readonly PartCategory[];
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

export const CategoryModal = ({ category, parentId, categories, onClose, onSaved }: ICategoryModalProps) => {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [parent, setParent] = useState((category?.parentId ?? parentId ?? '').toString());
  const [code, setCode] = useState(category?.code ?? '');
  const [name, setName] = useState(category?.name ?? '');
  const [nameEn, setNameEn] = useState(category?.nameEn ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [picture, setPicture] = useState<IPicture | null>(category?.imageUrl ? { url: category.imageUrl } : null);
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [isChecked, setIsChecked] = useState(false);
  const blocked = category ? idsBelow(categories, category.id) : [];

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!name.trim() || !code.trim()) {
      focusFirstError(form);
      return;
    }
    const { isDone } = await write(async () => {
      const [uploaded] = picture ? await uploadPictures([picture], 'parts') : [];
      setPicture(uploaded ?? null);
      const body: SaveRequest = {
        ...{ parentId: parent ? Number(parent) : null, code: code.trim(), name: name.trim(), isActive },
        ...{ nameEn: nameEn.trim() || null, description: description.trim() || null, imageUrl: uploaded?.url ?? null },
      };
      bodyOf(
        category
          ? await shopApi.PUT('/api/v1/admin/part-categories/{categoryId}', {
              params: { path: { categoryId: category.id } },
              body,
            })
          : await shopApi.POST('/api/v1/admin/part-categories', { params: { header: headersFor(body) }, body }),
      );
      await onSaved();
      notify({ tone: 'success', title: `Đã lưu ${name.trim()}.` });
    });
    if (isDone) onClose();
  };

  return (
    <Modal
      isOpen
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={category ? 'Sửa danh mục đồ lẻ' : 'Thêm danh mục đồ lẻ'}
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Lưu danh mục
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
          void save();
        }}
      >
        <TextField
          label="Tên danh mục"
          isRequired
          autoFocus
          maxLength={120}
          value={name}
          error={isChecked && !name.trim() ? 'Nhập tên danh mục.' : undefined}
          onValueChange={setName}
        />
        <TextField label="Tên tiếng Anh" maxLength={120} value={nameEn} onValueChange={setNameEn} />
        <SelectField
          label="Nằm trong"
          emptyLabel="Danh mục gốc"
          options={categories
            .filter(({ id }) => !blocked.includes(id))
            .map(({ id }) => ({ value: String(id), label: pathNameOf(categories, id) }))}
          value={parent}
          onValueChange={setParent}
        />
        <TextField
          label="Mã danh mục"
          isRequired
          hint={
            parent
              ? 'Chữ không dấu, số và dấu gạch, ví dụ VK-KIEM.'
              : 'Mã gốc 2 đến 6 ký tự, nằm trong SKU: UM-DL-VK-0001. Đổi mã không đổi SKU đã có.'
          }
          maxLength={24}
          value={code}
          error={isChecked && !code.trim() ? 'Nhập mã danh mục.' : undefined}
          onValueChange={setCode}
        />
        <TextAreaField label="Mô tả" rows={2} value={description} onValueChange={setDescription} />
        <PicturesField
          pictures={{ main: picture, gallery: [] }}
          hasGallery={false}
          onChange={({ main }) => {
            setPicture(main);
          }}
        />
        <Switch
          label="Hiện trên cửa hàng"
          description="Tắt thì khách không thấy danh mục này và các danh mục con; đồ lẻ vẫn giữ nguyên."
          checked={isActive}
          onCheckedChange={setIsActive}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};
