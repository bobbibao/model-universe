import { Button, Checkbox, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { type DeliverySetup, type OriginRequest, saveOrigin } from '../utils/setup';
import { completeValues, WholeFields, type WholeValues } from '../../../components/forms/whole-fields';
import { BOX_FIELDS, type BoxKey } from '../utils/box-fields';

type ViewConfig = NonNullable<OriginRequest['viewConfig']>;
const VIEW_OPTIONS = [
  { value: '1', label: 'Cho xem hàng, không cho thử' },
  { value: '2', label: 'Cho thử hàng' },
  { value: '3', label: 'Không cho xem hàng' },
] as const satisfies readonly { readonly value: ViewConfig; readonly label: string }[];

const WAREHOUSE_CODE = /^[A-Za-z0-9_-]{3,40}$/;

/** Typed only while no SuperAI describes the warehouse. */
const TYPED_FIELDS = [
  { key: 'warehouseName', label: 'Tên kho', maxLength: 120, isRequired: false },
  { key: 'phone', label: 'Số điện thoại', maxLength: 20, isRequired: false },
  { key: 'address', label: 'Số nhà, tên đường', maxLength: 255, isRequired: false },
  { key: 'communeName', label: 'Phường, xã', maxLength: 120, isRequired: false },
  { key: 'districtName', label: 'Quận, huyện', maxLength: 120, isRequired: true },
  { key: 'provinceName', label: 'Tỉnh, thành phố', maxLength: 120, isRequired: true },
] as const;
type TypedKey = (typeof TYPED_FIELDS)[number]['key'];

const DEFAULT_BOX: WholeValues<BoxKey> = { weightGram: 1200, lengthCm: 40, widthCm: 30, heightCm: 15 };

interface IOriginFormProps {
  readonly setup: DeliverySetup;
  readonly onSaved: () => Promise<void>;
}

/** Where carriers pick parcels up, and how they treat them. */
export const OriginForm = ({ setup: { origin, carrier }, onSaved }: IOriginFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const warehouses = carrier.warehouses.filter(({ isActive }) => isActive);
  const [warehouseCode, setWarehouseCode] = useState(origin?.warehouseCode ?? warehouses[0]?.code ?? '');
  const [typed, setTyped] = useState<Readonly<Record<TypedKey, string>>>(() => ({
    warehouseName: origin?.warehouseName ?? '',
    phone: origin?.phone ?? '',
    address: origin?.address ?? '',
    communeName: origin?.communeName ?? '',
    districtName: origin?.districtName ?? '',
    provinceName: origin?.provinceName ?? '',
  }));
  const [viewConfig, setViewConfig] = useState<ViewConfig>(origin?.viewConfig ?? '1');
  const [shouldBook, setShouldBook] = useState(origin?.autoCreate ?? true);
  const [box, setBox] = useState<WholeValues<BoxKey>>(origin?.defaultPackage ?? DEFAULT_BOX);
  const [isChecked, setIsChecked] = useState(false);
  const codeError = WAREHOUSE_CODE.test(warehouseCode.trim())
    ? undefined
    : carrier.isEnabled
      ? 'Chọn kho lấy hàng.'
      : 'Mã kho có 3 đến 40 chữ, số, dấu _ hoặc -.';
  const isTyped = TYPED_FIELDS.every(({ key, isRequired }) => !isRequired || typed[key].trim());

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const defaultPackage = completeValues(BOX_FIELDS, box);
    if (!defaultPackage || codeError || (!carrier.isEnabled && !isTyped)) return;
    await write(async () => {
      await saveOrigin({
        ...{ warehouseCode: warehouseCode.trim(), viewConfig, defaultPackage, autoCreate: shouldBook },
        ...(!carrier.isEnabled && typed),
      });
      await onSaved();
      notify({ tone: 'success', title: 'Đã lưu cài đặt giao hàng.' });
    });
  };

  return (
    <FormPageSection
      title="Kho lấy hàng"
      description="Hãng vận chuyển lấy hàng ở đây. Chưa lưu kho thì khách chưa xem được phí và chưa đặt giao tận nơi được."
      className="p-4 sm:p-5"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className={carrier.isEnabled ? 'grid grid-cols-1 items-start gap-5 xl:grid-cols-2' : 'space-y-4'}>
          <div className={carrier.isEnabled ? 'space-y-3.5' : 'grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2'}>
            {carrier.isEnabled ? (
              <SelectField
                label="Kho trên SuperAI"
                isRequired
                placeholder="Chọn kho"
                hint={
                  warehouses.length === 0 ? 'Chưa có kho nào đang hoạt động. Hãy thêm kho trên SuperAI.' : undefined
                }
                options={warehouses.map(({ code, name, address, provinceName }) => ({
                  value: code,
                  label: [name, address, provinceName].filter(Boolean).join(' · '),
                }))}
                value={warehouseCode}
                error={isChecked ? codeError : undefined}
                onValueChange={setWarehouseCode}
              />
            ) : (
              <TextField
                label="Mã kho"
                isRequired
                maxLength={40}
                value={warehouseCode}
                error={isChecked ? codeError : undefined}
                onValueChange={setWarehouseCode}
              />
            )}
            <SelectField
              label="Khi khách nhận hàng"
              options={VIEW_OPTIONS}
              value={viewConfig}
              onValueChange={(next) => {
                setViewConfig(next || '1');
              }}
            />
            {carrier.isEnabled
              ? null
              : TYPED_FIELDS.map(({ key, label, maxLength, isRequired }) => (
                  <TextField
                    key={key}
                    label={label}
                    isRequired={isRequired}
                    maxLength={maxLength}
                    value={typed[key]}
                    error={isChecked && isRequired && !typed[key].trim() ? 'Hãy nhập ô này.' : undefined}
                    onValueChange={(value) => {
                      setTyped((current) => ({ ...current, [key]: value }));
                    }}
                  />
                ))}
            {carrier.isEnabled ? (
              <Checkbox
                label="Tự tạo vận đơn sau khi cửa hàng xác nhận đơn"
                checked={shouldBook}
                onCheckedChange={(checked) => {
                  setShouldBook(checked === true);
                }}
              />
            ) : null}
          </div>
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold">Kiện mặc định cho một mô hình</legend>
            <div
              className={
                carrier.isEnabled
                  ? 'grid grid-cols-2 items-start gap-3'
                  : 'grid grid-cols-2 items-start gap-3 sm:grid-cols-4'
              }
            >
              <WholeFields
                fields={BOX_FIELDS}
                values={box}
                isChecked={isChecked}
                onChange={(key, value) => {
                  setBox((current) => ({ ...current, [key]: value }));
                }}
              />
            </div>
          </fieldset>
        </div>
        {carrier.isEnabled ? null : (
          <div>
            <Checkbox
              label="Tự tạo vận đơn sau khi cửa hàng xác nhận đơn"
              checked={shouldBook}
              onCheckedChange={(checked) => {
                setShouldBook(checked === true);
              }}
            />
          </div>
        )}
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Lưu cài đặt giao hàng
        </Button>
      </form>
    </FormPageSection>
  );
};
