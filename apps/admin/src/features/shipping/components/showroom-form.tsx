import { Button, FormPageSection, useToast } from '@mu/ui';
import { useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { TextField } from '../../../components/forms/fields';
import { useWrite } from '../../../hooks/use-write';
import { type DeliverySetup, saveShowroom } from '../utils/setup';
import { completeValues, type IWholeFieldSpec, WholeFields } from '../../../components/forms/whole-fields';

const TEXT_FIELDS = [
  { key: 'name', label: 'Tên hiển thị', maxLength: 120, min: 1 },
  { key: 'phone', label: 'Số điện thoại', maxLength: 20, min: 0 },
  { key: 'address', label: 'Địa chỉ đầy đủ', maxLength: 255, min: 4 },
  { key: 'city', label: 'Tỉnh, thành phố', maxLength: 120, min: 1 },
  { key: 'openingHours', label: 'Giờ mở cửa', maxLength: 200, min: 0 },
  { key: 'directions', label: 'Hướng dẫn đường đi', maxLength: 500, min: 0 },
] as const;
type TextKey = (typeof TEXT_FIELDS)[number]['key'];
const PHONE = /^\+?[0-9\s.-]{8,15}$/;

const PLACE_FIELDS = [
  { key: 'latitude', label: 'Vĩ độ', min: 8, max: 24 },
  { key: 'longitude', label: 'Kinh độ', min: 102, max: 110 },
] as const;
type PlaceKey = (typeof PLACE_FIELDS)[number]['key'];

const LEAD_FIELDS = [
  { key: 'leadHours', label: 'Chuẩn bị trước ít nhất (giờ)', min: 1, max: 168 },
] as const satisfies readonly IWholeFieldSpec<string>[];
const DEFAULT_LEAD_HOURS = 24;

const numberOf = (text: string): number => Number(text.trim().replace(',', '.'));

interface IShowroomFormProps {
  readonly showroom: DeliverySetup['showroom'];
  readonly onSaved: () => Promise<void>;
}

/** Where customers collect an order, as they see it at checkout. */
export const ShowroomForm = ({ showroom, onSaved }: IShowroomFormProps) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const [texts, setTexts] = useState<Readonly<Record<TextKey, string>>>(() => ({
    name: showroom?.name ?? '',
    phone: showroom?.phone ?? '',
    address: showroom?.address ?? '',
    city: showroom?.city ?? '',
    openingHours: showroom?.openingHours ?? '',
    directions: showroom?.directions ?? '',
  }));
  const [place, setPlace] = useState<Readonly<Record<PlaceKey, string>>>(() => ({
    latitude: String(showroom?.latitude ?? ''),
    longitude: String(showroom?.longitude ?? ''),
  }));
  const [lead, setLead] = useState<Readonly<Record<'leadHours', number | null>>>({
    leadHours: showroom?.leadHours ?? DEFAULT_LEAD_HOURS,
  });
  const [isChecked, setIsChecked] = useState(false);

  const textError = (key: TextKey, min: number): string | undefined => {
    const text = texts[key].trim();
    if (key === 'phone') return text && !PHONE.test(text) ? 'Chỉ nhập số, ví dụ 0901234567.' : undefined;
    return text.length < min ? 'Hãy nhập ô này.' : undefined;
  };
  const isPlaceEmpty = PLACE_FIELDS.every(({ key }) => !place[key].trim());
  const placeError = ({ key, min, max }: (typeof PLACE_FIELDS)[number]): string | undefined => {
    if (isPlaceEmpty) return undefined;
    const value = numberOf(place[key]);
    return place[key].trim() && value >= min && value <= max ? undefined : `Từ ${min} đến ${max}.`;
  };

  const save = async (): Promise<void> => {
    setIsChecked(true);
    const leadHours = completeValues(LEAD_FIELDS, lead)?.leadHours;
    const isWrong =
      TEXT_FIELDS.some(({ key, min }) => textError(key, min)) || PLACE_FIELDS.some((field) => placeError(field));
    if (leadHours === undefined || isWrong) return;
    await write(async () => {
      await saveShowroom({
        ...texts,
        latitude: isPlaceEmpty ? null : numberOf(place.latitude),
        longitude: isPlaceEmpty ? null : numberOf(place.longitude),
        leadHours,
      });
      await onSaved();
      notify({ tone: 'success', title: 'Đã lưu địa chỉ cửa hàng.' });
    });
  };

  return (
    <FormPageSection
      title="Nơi khách đến nhận hàng"
      description="Khách chọn nhận tại cửa hàng sẽ thấy địa chỉ này khi đặt và trong đơn của họ."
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
        <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2">
          {TEXT_FIELDS.map(({ key, label, maxLength, min }) => (
            <div key={key} className={key === 'address' || key === 'directions' ? 'sm:col-span-2' : undefined}>
              <TextField
                label={label}
                isRequired={min > 0}
                maxLength={maxLength}
                value={texts[key]}
                error={isChecked ? textError(key, min) : undefined}
                onValueChange={(value) => {
                  setTexts((current) => ({ ...current, [key]: value }));
                }}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-3">
          <WholeFields
            fields={LEAD_FIELDS}
            values={lead}
            isChecked={isChecked}
            onChange={(key, value) => {
              setLead({ [key]: value });
            }}
          />
          {PLACE_FIELDS.map((field) => (
            <TextField
              key={field.key}
              label={field.label}
              inputMode="decimal"
              value={place[field.key]}
              error={isChecked ? placeError(field) : undefined}
              onValueChange={(value) => {
                setPlace((current) => ({ ...current, [field.key]: value }));
              }}
            />
          ))}
        </div>
        {problem ? <Alert>{problem}</Alert> : null}
        <Button type="submit" isLoading={isBusy}>
          Lưu địa chỉ cửa hàng
        </Button>
      </form>
    </FormPageSection>
  );
};
