import { Button, Checkbox, Modal, useToast } from '@mu/ui';
import { useId, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import type { Supplier } from '../utils/supplier';
import { createSupplier, type SaveSupplierBody, updateSupplier } from '../utils/supplier-writes';

interface ISupplierDraft {
  readonly id?: number;
  readonly name: string;
  readonly contactName: string;
  readonly contactPhone: string;
  readonly contactEmail: string;
  readonly website: string;
  readonly logo: string | null;
  readonly isActive: boolean;
}

interface ISupplierFieldErrors {
  readonly name?: string;
  readonly contactPhone?: string;
  readonly contactEmail?: string;
  readonly website?: string;
}

const MAX_LENGTH = 255;
const PHONE_PATTERN = /^\+?[0-9\s.-]{8,15}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const optionalText = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const isValidHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const validateDraft = (draft: ISupplierDraft): ISupplierFieldErrors => {
  const phone = draft.contactPhone.trim();
  const email = draft.contactEmail.trim();
  const website = draft.website.trim();
  return {
    ...(draft.name.trim() === '' && { name: 'Vui lòng nhập tên nhà cung cấp.' }),
    ...(phone !== '' && !PHONE_PATTERN.test(phone) && { contactPhone: 'Nhập số điện thoại gồm 8 đến 15 chữ số.' }),
    ...(email !== '' &&
      !EMAIL_PATTERN.test(email) && { contactEmail: 'Nhập đúng địa chỉ email, ví dụ ten@congty.vn.' }),
    ...(website !== '' && !isValidHttpUrl(website) && { website: 'Website phải bắt đầu bằng http:// hoặc https://.' }),
  };
};

const toBody = (draft: ISupplierDraft): SaveSupplierBody => ({
  name: draft.name.trim(),
  contactName: optionalText(draft.contactName),
  contactPhone: optionalText(draft.contactPhone),
  contactEmail: optionalText(draft.contactEmail)?.toLowerCase() ?? null,
  website: optionalText(draft.website),
  logo: draft.logo,
  isActive: draft.isActive,
});

const draftFrom = (supplier: Supplier | null): ISupplierDraft =>
  supplier
    ? {
        id: supplier.id,
        name: supplier.name,
        contactName: supplier.contactName ?? '',
        contactPhone: supplier.contactPhone ?? '',
        contactEmail: supplier.contactEmail ?? '',
        website: supplier.website ?? '',
        logo: supplier.logo,
        isActive: supplier.isActive,
      }
    : {
        name: '',
        contactName: '',
        contactPhone: '',
        contactEmail: '',
        website: '',
        logo: null,
        isActive: true,
      };

interface ISupplierModalProps {
  readonly supplier: Supplier | null;
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

export const SupplierModal = ({ supplier, onClose, onSaved }: ISupplierModalProps) => {
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const formId = useId();
  const [draft, setDraft] = useState<ISupplierDraft>(() => draftFrom(supplier));
  const [errors, setErrors] = useState<ISupplierFieldErrors>({});

  const save = async (): Promise<void> => {
    const nextErrors = validateDraft(draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const body = toBody(draft);
    const { isDone } = await write(async () => {
      if (draft.id === undefined) await createSupplier(body, headersFor(body));
      else await updateSupplier(draft.id, body);
      await onSaved();
    });
    if (!isDone) return;
    notify({ tone: 'success', title: `Đã lưu nhà cung cấp ${body.name}.` });
    onClose();
  };

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={draft.id === undefined ? 'Thêm nhà cung cấp' : 'Sửa nhà cung cấp'}
      footer={
        <>
          <Button variant="ghost" disabled={isBusy} onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form={formId} isLoading={isBusy}>
            Lưu nhà cung cấp
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextField
          label="Tên nhà cung cấp"
          isRequired
          autoFocus
          maxLength={MAX_LENGTH}
          className="sm:col-span-2"
          value={draft.name}
          error={errors.name}
          onValueChange={(name) => {
            setDraft({ ...draft, name });
          }}
        />
        <TextField
          label="Người liên hệ"
          maxLength={MAX_LENGTH}
          value={draft.contactName}
          onValueChange={(contactName) => {
            setDraft({ ...draft, contactName });
          }}
        />
        <TextField
          label="Số điện thoại"
          type="tel"
          maxLength={MAX_LENGTH}
          value={draft.contactPhone}
          error={errors.contactPhone}
          onValueChange={(contactPhone) => {
            setDraft({ ...draft, contactPhone });
          }}
        />
        <TextField
          label="Email"
          type="email"
          maxLength={MAX_LENGTH}
          value={draft.contactEmail}
          error={errors.contactEmail}
          onValueChange={(contactEmail) => {
            setDraft({ ...draft, contactEmail });
          }}
        />
        <TextField
          label="Website"
          placeholder="https://"
          maxLength={MAX_LENGTH}
          value={draft.website}
          error={errors.website}
          onValueChange={(website) => {
            setDraft({ ...draft, website });
          }}
        />
        <div className="sm:col-span-2">
          <Checkbox
            label="Đang hợp tác (hiển thị khi chọn nhà cung cấp cho sản phẩm)"
            checked={draft.isActive}
            onCheckedChange={(checked) => {
              setDraft({ ...draft, isActive: checked === true });
            }}
          />
        </div>
        {problem ? (
          <div className="sm:col-span-2">
            <Alert>{problem}</Alert>
          </div>
        ) : null}
      </form>
    </Modal>
  );
};
