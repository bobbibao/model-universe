import { Button, Checkbox, FormPageSection, formatVnd, Modal, useToast } from '@mu/ui';
import { useId, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { kg } from '../utils/delivery';
import { type Carton, saveCarton } from '../utils/setup';
import {
  completeValues,
  type IWholeFieldSpec,
  WholeFields,
  type WholeValues,
} from '../../../components/forms/whole-fields';

const CODE = /^[A-Z0-9-]{2,32}$/;
const NAME_MAX = 80;

const INSIDE_FIELDS = [
  { key: 'innerLengthCm', label: 'Trong: dài (cm)', min: 1, max: 200 },
  { key: 'innerWidthCm', label: 'Trong: rộng (cm)', min: 1, max: 200 },
  { key: 'innerHeightCm', label: 'Trong: cao (cm)', min: 1, max: 200 },
] as const satisfies readonly IWholeFieldSpec<string>[];
const OUTSIDE_FIELDS = [
  { key: 'outerLengthCm', label: 'Ngoài: dài (cm)', min: 1, max: 210 },
  { key: 'outerWidthCm', label: 'Ngoài: rộng (cm)', min: 1, max: 210 },
  { key: 'outerHeightCm', label: 'Ngoài: cao (cm)', min: 1, max: 210 },
] as const satisfies readonly IWholeFieldSpec<string>[];
const OTHER_FIELDS = [
  { key: 'tareWeightGram', label: 'Vỏ thùng (g)', min: 0, max: 10_000 },
  { key: 'maxLoadGram', label: 'Chứa tối đa (g)', min: 100, max: 100_000 },
  { key: 'costVnd', label: 'Giá thùng (₫)', min: 0, max: 1_000_000 },
] as const satisfies readonly IWholeFieldSpec<string>[];
const FIELDS = [...INSIDE_FIELDS, ...OUTSIDE_FIELDS, ...OTHER_FIELDS];
type CartonKey = (typeof FIELDS)[number]['key'];

const NEW_SIZES: WholeValues<CartonKey> = {
  ...{ innerLengthCm: null, innerWidthCm: null, innerHeightCm: null },
  ...{ outerLengthCm: null, outerWidthCm: null, outerHeightCm: null },
  ...{ tareWeightGram: null, maxLoadGram: 20_000, costVnd: 0 },
};

interface ICartonModalProps {
  /** `null` for a new one. */
  readonly carton: Carton | null;
  readonly takenCodes: readonly string[];
  readonly onClose: () => void;
  readonly onSaved: () => Promise<void>;
}

const CartonModal = ({ carton, takenCodes, onClose, onSaved }: ICartonModalProps) => {
  const formId = useId();
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [code, setCode] = useState(carton?.code ?? '');
  const [name, setName] = useState(carton?.name ?? '');
  const [sizes, setSizes] = useState<WholeValues<CartonKey>>(carton ?? NEW_SIZES);
  const [isActive, setIsActive] = useState(carton?.isActive ?? true);
  const [isChecked, setIsChecked] = useState(false);
  const typedCode = code.trim().toUpperCase();
  const complete = completeValues(FIELDS, sizes);
  const isTooThin =
    complete !== null &&
    (complete.outerLengthCm < complete.innerLengthCm ||
      complete.outerWidthCm < complete.innerWidthCm ||
      complete.outerHeightCm < complete.innerHeightCm);

  const codeError = (): string | undefined => {
    if (!CODE.test(typedCode)) return 'Mã có 2 đến 32 chữ, số hoặc dấu -.';
    return carton === null && takenCodes.includes(typedCode) ? 'Đã có thùng mang mã này.' : undefined;
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    if (!complete || isTooThin || codeError() || !name.trim()) return;
    await write(async () => {
      await saveCarton({ ...complete, code: typedCode, name: name.trim(), isActive });
      await onSaved();
      notify({ tone: 'success', title: `Đã lưu thùng ${typedCode}.` });
      onClose();
    });
  };

  const fieldsOf = (fields: readonly IWholeFieldSpec<CartonKey>[]) => (
    <div className="grid grid-cols-2 items-start gap-4 sm:grid-cols-3">
      <WholeFields
        fields={fields}
        values={sizes}
        isChecked={isChecked}
        onChange={(key, value) => {
          setSizes((current) => ({ ...current, [key]: value }));
        }}
      />
    </div>
  );

  return (
    <Modal
      isOpen
      size="lg"
      onOpenChange={() => {
        if (!isBusy) onClose();
      }}
      title={carton ? `Sửa thùng ${carton.code}` : 'Thêm thùng'}
      description="Kích thước trong để xếp hàng, kích thước ngoài là số hãng đo."
      footer={
        <Button type="submit" form={formId} isLoading={isBusy}>
          Lưu thùng
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <TextField
            label="Mã thùng"
            isRequired
            disabled={carton !== null}
            maxLength={32}
            value={code}
            error={isChecked ? codeError() : undefined}
            onValueChange={setCode}
          />
          <TextField
            label="Tên thùng"
            isRequired
            maxLength={NAME_MAX}
            value={name}
            error={isChecked && !name.trim() ? 'Hãy nhập tên thùng.' : undefined}
            onValueChange={setName}
          />
        </div>
        {fieldsOf(INSIDE_FIELDS)}
        {fieldsOf(OUTSIDE_FIELDS)}
        {isChecked && isTooThin ? <Alert>Kích thước ngoài không được nhỏ hơn kích thước trong.</Alert> : null}
        {fieldsOf(OTHER_FIELDS)}
        <Checkbox
          label="Đang dùng"
          checked={isActive}
          onCheckedChange={(checked) => {
            setIsActive(checked === true);
          }}
        />
        {problem ? <Alert>{problem}</Alert> : null}
      </form>
    </Modal>
  );
};

interface ICartonsSectionProps {
  readonly cartons: readonly Carton[];
  readonly onSaved: () => Promise<void>;
}

/** The cartons the shop packs with. One that earlier orders used stays and is only taken out of use. */
export const CartonsSection = ({ cartons, onSaved }: ICartonsSectionProps) => {
  const section = useRef<HTMLElement>(null);
  const [edited, setEdited] = useState<Carton | null>();

  useReturnFocus(edited !== undefined, section);

  return (
    <FormPageSection
      ref={section}
      title="Thùng carton"
      description="Thùng không xóa được vì đơn cũ còn dùng, chỉ ngừng dùng."
      actions={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setEdited(null);
          }}
        >
          Thêm thùng
        </Button>
      }
    >
      {cartons.length === 0 ? <p className="text-sm">Chưa có thùng nào.</p> : null}
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {cartons.map((carton) => (
          <li key={carton.code} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className={carton.isActive ? undefined : 'opacity-60'}>
              <p className="font-medium">
                {carton.name} ({carton.code}){carton.isActive ? '' : ' · ngừng dùng'}
              </p>
              <p className="text-muted dark:text-bodydark">
                trong {carton.innerLengthCm} × {carton.innerWidthCm} × {carton.innerHeightCm} cm · ngoài{' '}
                {carton.outerLengthCm} × {carton.outerWidthCm} × {carton.outerHeightCm} cm · chứa{' '}
                {kg(carton.maxLoadGram)} · {formatVnd(carton.costVnd)}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Sửa thùng ${carton.code}`}
              onClick={() => {
                setEdited(carton);
              }}
            >
              Sửa
            </Button>
          </li>
        ))}
      </ul>
      {edited !== undefined ? (
        <CartonModal
          carton={edited}
          takenCodes={cartons.map(({ code }) => code)}
          onSaved={onSaved}
          onClose={() => {
            setEdited(undefined);
          }}
        />
      ) : null}
    </FormPageSection>
  );
};
