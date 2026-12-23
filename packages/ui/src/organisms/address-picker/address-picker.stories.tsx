import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  AddressPicker,
  type AddressMode,
  type IAddressDraft,
  type IAddressSuggestion,
  type IAddressUnit,
} from './address-picker';

const NEW_PROVINCES: readonly IAddressUnit[] = [
  { code: 'P29', name: 'Thành phố Hồ Chí Minh' },
  { code: 'P01', name: 'Thành phố Hà Nội' },
  { code: 'P15', name: 'Thành phố Đà Nẵng' },
];

const OLD_PROVINCES: readonly IAddressUnit[] = [
  { code: '79', name: 'Thành phố Hồ Chí Minh' },
  { code: '01', name: 'Thành phố Hà Nội' },
];

const OLD_DISTRICTS: Readonly<Record<string, readonly IAddressUnit[]>> = {
  '79': [
    { code: '760', name: 'Quận 1' },
    { code: '770', name: 'Quận 3' },
    { code: '769', name: 'Thành phố Thủ Đức' },
  ],
  '01': [
    { code: '001', name: 'Quận Ba Đình' },
    { code: '002', name: 'Quận Hoàn Kiếm' },
  ],
};

const NEW_WARDS: Readonly<Record<string, readonly IAddressUnit[]>> = {
  P29: [
    { code: 'P29C0101', name: 'Phường Bến Nghé' },
    { code: 'P29C0102', name: 'Phường Sài Gòn' },
    { code: 'P29C0103', name: 'Phường Tân Định' },
  ],
  P01: [
    { code: 'P01C0001', name: 'Phường Hoàn Kiếm' },
    { code: 'P01C0002', name: 'Phường Ba Đình' },
  ],
  P15: [{ code: 'P15C0001', name: 'Phường Hải Châu' }],
};

const OLD_WARDS: Readonly<Record<string, readonly IAddressUnit[]>> = {
  '760': [
    { code: '26734', name: 'Phường Bến Nghé' },
    { code: '26737', name: 'Phường Bến Thành' },
  ],
  '770': [{ code: '27127', name: 'Phường Võ Thị Sáu' }],
  '769': [{ code: '26833', name: 'Phường Thảo Điền' }],
  '001': [{ code: '00001', name: 'Phường Phúc Xá' }],
  '002': [{ code: '00037', name: 'Phường Hàng Trống' }],
};

const SAMPLE_SUGGESTIONS: readonly IAddressSuggestion[] = [
  {
    id: 'sug-1',
    street: '12 Lê Lợi',
    ward: 'Phường Bến Nghé',
    district: 'Quận 1',
    province: 'Thành phố Hồ Chí Minh',
    latitude: 10.7736,
    longitude: 106.7019,
  },
  {
    id: 'sug-2',
    street: '120 Nguyễn Huệ',
    ward: 'Phường Bến Nghé',
    district: 'Quận 1',
    province: 'Thành phố Hồ Chí Minh',
    latitude: 10.7745,
    longitude: 106.7034,
  },
];

const MapPlaceholder = () => (
  <div className="flex h-56 w-full flex-col items-center justify-center bg-fill/60 text-sm text-muted dark:bg-navy-900/50 dark:text-store-muted">
    <span className="font-medium text-ink dark:text-white">Map slot (MapLibre / Openmap)</span>
    <span className="mt-1 text-xs">Chạm hoặc kéo ghim để chọn vị trí giao hàng</span>
  </div>
);

const InteractiveAddressDemo = ({
  initialMode = 'new',
  initialValue = {},
  isCompact = false,
  hasError = false,
  isLocating = false,
}: {
  readonly initialMode?: AddressMode;
  readonly initialValue?: IAddressDraft;
  readonly isCompact?: boolean;
  readonly hasError?: boolean;
  readonly isLocating?: boolean;
}) => {
  const [mode, setMode] = useState<AddressMode>(initialMode);
  const [draft, setDraft] = useState<IAddressDraft>(initialValue);

  const provinces = mode === 'new' ? NEW_PROVINCES : OLD_PROVINCES;
  const districts = mode === 'old' && draft.provinceCode ? (OLD_DISTRICTS[draft.provinceCode] ?? []) : [];
  const wards =
    mode === 'new'
      ? draft.provinceCode
        ? (NEW_WARDS[draft.provinceCode] ?? [])
        : []
      : draft.districtCode
        ? (OLD_WARDS[draft.districtCode] ?? [])
        : [];
  const filteredSuggestions =
    draft.street && draft.street.trim().length >= 2
      ? SAMPLE_SUGGESTIONS.filter((item) => item.street.toLowerCase().includes(draft.street?.toLowerCase() ?? ''))
      : [];

  return (
    <div className="max-w-2xl rounded-card border border-line bg-surface p-5 dark:border-strokedark dark:bg-boxdark">
      <AddressPicker
        value={draft}
        onChange={setDraft}
        mode={mode}
        onModeChange={setMode}
        provinces={provinces}
        districts={districts}
        wards={wards}
        suggestions={filteredSuggestions}
        onLocateClick={() => {
          setDraft({
            provinceCode: mode === 'new' ? 'P29' : '79',
            provinceName: 'Thành phố Hồ Chí Minh',
            ...(mode === 'old' ? { districtCode: '760', districtName: 'Quận 1' } : {}),
            communeCode: mode === 'new' ? 'P29C0101' : '26734',
            communeName: 'Phường Bến Nghé',
            street: '12 Lê Lợi',
            latitude: 10.7736,
            longitude: 106.7019,
          });
        }}
        isLocating={isLocating}
        isCompact={isCompact}
        hasError={hasError}
        mapSlot={<MapPlaceholder />}
      />
    </div>
  );
};

const meta = {
  title: 'Organisms/AddressPicker',
  component: AddressPicker,
  tags: ['autodocs'],
  args: {
    value: {},
    onChange: () => undefined,
    provinces: NEW_PROVINCES,
    wards: [],
  },
} satisfies Meta<typeof AddressPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewTwoLevelAddress: Story = {
  render: () => <InteractiveAddressDemo initialMode="new" />,
};

export const OldThreeLevelAddress: Story = {
  render: () => <InteractiveAddressDemo initialMode="old" />,
};

export const CompactCheckoutSavedAddress: Story = {
  render: () => (
    <InteractiveAddressDemo
      initialMode="new"
      isCompact
      initialValue={{
        provinceCode: 'P29',
        provinceName: 'Thành phố Hồ Chí Minh',
        communeCode: 'P29C0101',
        communeName: 'Phường Bến Nghé',
        street: '12 Lê Lợi',
      }}
    />
  ),
};

export const ErrorAndLocatingState: Story = {
  render: () => <InteractiveAddressDemo hasError isLocating />,
};
