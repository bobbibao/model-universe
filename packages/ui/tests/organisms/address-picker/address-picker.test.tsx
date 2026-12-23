import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  AddressPicker,
  filterAddressUnits,
  normalizeAreaName,
  stripAreaPrefix,
  type AddressMode,
  type IAddressDraft,
  type IAddressSuggestion,
  type IAddressUnit,
} from '../../../src/organisms/address-picker/address-picker';

const PROVINCES_NEW: readonly IAddressUnit[] = [
  { code: 'P29', name: 'Thành phố Hồ Chí Minh' },
  { code: 'P01', name: 'Thành phố Hà Nội' },
];

const WARDS_NEW: readonly IAddressUnit[] = [
  { code: 'P29C0101', name: 'Phường Bến Nghé' },
  { code: 'P29C0102', name: 'Phường 01' },
];

const DISTRICTS_OLD: readonly IAddressUnit[] = [
  { code: '760', name: 'Quận 1' },
  { code: '770', name: 'Quận 3' },
];

const WARDS_OLD: readonly IAddressUnit[] = [
  { code: '26734', name: 'Phường Bến Nghé' },
  { code: '26737', name: 'Phường Bến Thành' },
];

const SUGGESTIONS: readonly IAddressSuggestion[] = [
  {
    placeId: 'place-1',
    street: '12 Lê Lợi',
    ward: 'Phường Bến Nghé',
    district: 'Quận 1',
    province: 'Thành phố Hồ Chí Minh',
    latitude: 10.7736,
    longitude: 106.7019,
  },
];

describe('area name helpers', () => {
  it('normalizes Vietnamese diacritics and đ/Đ', () => {
    expect(normalizeAreaName('  Thành phố   Đà Nẵng ')).toBe('thanh pho da nang');
    expect(normalizeAreaName('Quận Đống Đa')).toBe('quan dong da');
  });

  it('strips administrative prefixes and leading zeroes', () => {
    expect(stripAreaPrefix('Thành phố Hà Nội')).toBe('ha noi');
    expect(stripAreaPrefix('TP. Hồ Chí Minh')).toBe('ho chi minh');
    expect(stripAreaPrefix('Quận 1')).toBe('1');
    expect(stripAreaPrefix('q1')).toBe('1');
    expect(stripAreaPrefix('Phường 01')).toBe('1');
    expect(stripAreaPrefix('P.05')).toBe('5');
  });

  it('filters address units diacritic-insensitively and respects limit', () => {
    const units: readonly IAddressUnit[] = [
      { code: '1', name: 'Quận 1' },
      { code: '2', name: 'Quận 10' },
      { code: '3', name: 'Thành phố Hà Nội' },
    ];

    expect(filterAddressUnits(units, 'q1')).toEqual([
      { code: '1', name: 'Quận 1' },
      { code: '2', name: 'Quận 10' },
    ]);
    expect(filterAddressUnits(units, 'ha noi')).toEqual([{ code: '3', name: 'Thành phố Hà Nội' }]);
    expect(filterAddressUnits(units, '', 2)).toHaveLength(2);
  });
});

describe('AddressPicker', () => {
  it('supports 2-level new mode and switching to 3-level old mode', async () => {
    const user = userEvent.setup();
    const handleModeChange = vi.fn();

    const Harness = () => {
      const [mode, setMode] = useState<AddressMode>('new');
      const [draft, setDraft] = useState<IAddressDraft>({});

      return (
        <AddressPicker
          value={draft}
          onChange={setDraft}
          mode={mode}
          onModeChange={(nextMode) => {
            handleModeChange(nextMode);
            setMode(nextMode);
          }}
          provinces={PROVINCES_NEW}
          districts={DISTRICTS_OLD}
          wards={mode === 'new' ? WARDS_NEW : WARDS_OLD}
          idPrefix="checkout"
        />
      );
    };

    render(<Harness />);

    expect(screen.getByRole('radio', { name: 'Địa chỉ mới' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Tỉnh/Thành phố')).toBeInTheDocument();
    expect(screen.queryByLabelText('Quận/Huyện')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Phường/Xã')).toBeDisabled();

    // Search diacritic-insensitively and press Enter to select top match
    const provinceInput = screen.getByLabelText('Tỉnh/Thành phố');
    await user.click(provinceInput);
    await user.type(provinceInput, 'ho chi minh');
    expect(screen.getByRole('listbox', { name: 'Tỉnh/Thành phố' })).toBeInTheDocument();
    await user.keyboard('{Enter}');

    expect(provinceInput).toHaveValue('Thành phố Hồ Chí Minh');
    const wardInput = screen.getByLabelText('Phường/Xã');
    expect(wardInput).toBeEnabled();

    await user.click(wardInput);
    await user.type(wardInput, 'ben nghe');
    await user.keyboard('{Enter}');
    expect(wardInput).toHaveValue('Phường Bến Nghé');

    // Switch to 3-level old mode clears areas and reveals District combobox
    await user.click(screen.getByRole('radio', { name: 'Địa chỉ cũ' }));
    expect(handleModeChange).toHaveBeenCalledWith('old');
    expect(screen.getByLabelText('Quận/Huyện')).toBeInTheDocument();
    expect(screen.getByLabelText('Tỉnh/Thành phố')).toHaveValue('');
    expect(screen.getByLabelText('Quận/Huyện')).toBeDisabled();
    expect(screen.getByLabelText('Phường/Xã')).toBeDisabled();
  });

  it('displays street suggestions and invokes onSelectSuggestion', async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const handleSelectSuggestion = vi.fn();

    render(
      <AddressPicker
        value={{ street: '12 Le' }}
        onChange={handleChange}
        provinces={PROVINCES_NEW}
        wards={WARDS_NEW}
        suggestions={SUGGESTIONS}
        onSelectSuggestion={handleSelectSuggestion}
      />,
    );

    const streetInput = screen.getByLabelText('Số nhà, tên đường');
    await user.click(streetInput);

    const suggestionButton = screen.getByRole('button', { name: /12 Lê Lợi/u });
    expect(suggestionButton).toBeInTheDocument();
    await user.click(suggestionButton);

    expect(handleSelectSuggestion).toHaveBeenCalledWith(SUGGESTIONS[0]);
  });

  it('renders locate button, collapsible map slot, compact folding, and error alert', async () => {
    const user = userEvent.setup();
    const handleLocate = vi.fn();

    const { rerender } = render(
      <AddressPicker
        value={{ communeCode: 'P29C0101', street: '12 Lê Lợi' }}
        onChange={vi.fn()}
        provinces={PROVINCES_NEW}
        wards={WARDS_NEW}
        isCompact
        onLocateClick={handleLocate}
        mapSlot={<div data-testid="map-view">Map Canvas</div>}
        hasError
        errorMessage="Lỗi tải dữ liệu"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi tải dữ liệu');
    // Compact mode folds map away when an address already exists
    expect(screen.queryByTestId('map-view')).not.toBeInTheDocument();

    const toggleMapButton = screen.getByRole('button', { name: 'Ghim trên bản đồ' });
    expect(toggleMapButton).toHaveClass('min-h-11');
    await user.click(toggleMapButton);
    expect(screen.getByTestId('map-view')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ẩn bản đồ' })).toHaveAttribute('aria-expanded', 'true');

    const locateButton = screen.getByRole('button', { name: 'Vị trí hiện tại' });
    expect(locateButton).toHaveClass('min-h-11');
    await user.click(locateButton);
    expect(handleLocate).toHaveBeenCalledTimes(1);

    rerender(
      <AddressPicker
        value={{}}
        onChange={vi.fn()}
        provinces={PROVINCES_NEW}
        wards={WARDS_NEW}
        onLocateClick={handleLocate}
        isLocating
      />,
    );

    expect(screen.getByRole('button', { name: 'Đang xác định vị trí…' })).toBeDisabled();
  });
});
