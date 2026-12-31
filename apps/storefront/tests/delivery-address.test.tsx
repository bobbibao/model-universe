import type { IAddressDraft, IAddressUnit } from '@mu/ui';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AreaSelect } from '@/features/delivery/components/area-select';
import { DeliveryAddressPicker } from '@/features/delivery/components/delivery-address-picker';
import { getClientMessages } from '@/i18n/messages';
import { fakeVisitorApi, refusal } from './visitor-api';

const PROVINCES: readonly IAddressUnit[] = [
  { code: 'P01', name: 'Thành phố Hà Nội' },
  { code: 'P15', name: 'Thành phố Đà Nẵng' },
  { code: 'P29', name: 'Thành phố Hồ Chí Minh' },
];

const renderAddress = (node: ReactNode) =>
  render(
    <NextIntlClientProvider locale="vi" messages={getClientMessages('vi', ['address'])} timeZone="Asia/Ho_Chi_Minh">
      {node}
    </NextIntlClientProvider>,
  );

const ControlledPicker = ({ initial = {} }: { readonly initial?: IAddressDraft }) => {
  const [draft, setDraft] = useState<IAddressDraft>(initial);
  return <DeliveryAddressPicker value={draft} onChange={setDraft} isCompact />;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AreaSelect combobox', () => {
  it('supports ARIA listbox semantics, keyboard navigation, Escape scoping and outside press', () => {
    const onChange = vi.fn();
    const onParentEscape = vi.fn();
    const onDocumentEscape = vi.fn();
    const listen = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onDocumentEscape();
    };
    document.addEventListener('keydown', listen);

    try {
      const { rerender } = render(
        <div>
          <button type="button">Outside</button>
          <div
            onKeyDown={(event) => {
              if (event.key === 'Escape') onParentEscape();
            }}
          >
            <AreaSelect
              label="Tỉnh/Thành phố"
              placeholder="Tìm tỉnh/thành"
              units={PROVINCES}
              value="P15"
              onChange={onChange}
            />
          </div>
        </div>,
      );

      const input = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' });
      expect(input).toHaveAttribute('aria-expanded', 'false');
      expect(input).toHaveAttribute('aria-controls');
      expect(input).not.toHaveAttribute('aria-activedescendant');

      fireEvent.focus(input);
      const listbox = screen.getByRole('listbox', { name: 'Tỉnh/Thành phố' });
      expect(input).toHaveAttribute('aria-expanded', 'true');
      expect(input).toHaveAttribute('aria-controls', listbox.id);

      const options = within(listbox).getAllByRole('option');
      expect(options).toHaveLength(3);
      expect(options[0]).toHaveAttribute('aria-selected', 'false');
      expect(options[1]).toHaveAttribute('aria-selected', 'true');
      expect(options[2]).toHaveAttribute('aria-selected', 'false');
      expect(input).toHaveAttribute('aria-activedescendant', options[1]!.id);

      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(input).toHaveAttribute('aria-activedescendant', options[2]!.id);
      fireEvent.keyDown(input, { key: 'Home' });
      expect(input).toHaveAttribute('aria-activedescendant', options[0]!.id);
      fireEvent.keyDown(input, { key: 'End' });
      expect(input).toHaveAttribute('aria-activedescendant', options[2]!.id);
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(input).toHaveAttribute('aria-activedescendant', options[1]!.id);

      fireEvent.keyDown(input, { key: 'Escape' });
      expect(input).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(onParentEscape).not.toHaveBeenCalled();
      expect(onDocumentEscape).not.toHaveBeenCalled();

      fireEvent.keyDown(input, { key: 'Escape' });
      expect(onParentEscape).toHaveBeenCalledTimes(1);
      expect(onDocumentEscape).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      fireEvent.keyDown(input, { key: 'End' });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onChange).toHaveBeenCalledWith(PROVINCES[2]);
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

      rerender(
        <div>
          <button type="button">Outside</button>
          <div>
            <AreaSelect
              label="Tỉnh/Thành phố"
              placeholder="Tìm tỉnh/thành"
              units={PROVINCES}
              value="P29"
              onChange={onChange}
            />
          </div>
        </div>,
      );
      fireEvent.click(input);
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(input).toHaveAttribute('aria-expanded', 'false');
    } finally {
      document.removeEventListener('keydown', listen);
    }
  });
});

describe('DeliveryAddressPicker areas and device location', () => {
  it('offers a retry when areas fail to load and preserves what was typed', async () => {
    let isFailed = true;
    const api = fakeVisitorApi({
      'GET /api/v1/shipping/config': { body: { hasAreas: true, codLimitVnd: 0, mapStyleUrl: null } },
      'GET /api/v1/shipping/provinces': () => (isFailed ? refusal(503, 'UNAVAILABLE') : { body: PROVINCES }),
      'GET /api/v1/shipping/address-suggestions': { body: [] },
    });

    renderAddress(<ControlledPicker />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không tải được danh mục địa chỉ.');

    const province = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' });
    fireEvent.focus(province);
    fireEvent.change(province, { target: { value: 'Hồ Chí' } });
    const street = screen.getByLabelText('Số nhà, tên đường');
    fireEvent.change(street, { target: { value: '12 Lê Lợi' } });
    expect(province).toHaveValue('Hồ Chí');
    expect(street).toHaveValue('12 Lê Lợi');

    isFailed = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(province).toHaveValue('Hồ Chí');
    expect(street).toHaveValue('12 Lê Lợi');

    fireEvent.focus(province);
    expect(await screen.findByRole('option', { name: 'Thành phố Hồ Chí Minh' })).toBeInTheDocument();
    expect(api.callsOf('GET /api/v1/shipping/provinces')).toHaveLength(2);
  });

  it('shows working state and explains denied, unavailable and timed-out location while keeping manual entry open', async () => {
    fakeVisitorApi({
      'GET /api/v1/shipping/config': { body: { hasAreas: true, codLimitVnd: 0, mapStyleUrl: null } },
      'GET /api/v1/shipping/provinces': { body: PROVINCES },
      'GET /api/v1/shipping/address-suggestions': { body: [] },
    });

    let failWith: ((error: GeolocationPositionError) => void) | undefined;
    const getCurrentPosition = vi.fn((_ok: PositionCallback, onError?: PositionErrorCallback | null) => {
      failWith = onError ?? undefined;
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
    });

    renderAddress(<ControlledPicker />);
    const street = screen.getByLabelText('Số nhà, tên đường');
    const province = screen.getByRole('combobox', { name: 'Tỉnh/Thành phố' });

    const cases = [
      [1, 'Bạn chưa cấp quyền vị trí; bạn có thể chọn khu vực và nhập địa chỉ bên dưới.'],
      [2, 'Không xác định được vị trí lúc này; bạn có thể chọn khu vực và nhập địa chỉ bên dưới.'],
      [3, 'Xác định vị trí quá lâu; bạn có thể thử lại hoặc chọn địa chỉ bên dưới.'],
    ] as const;

    for (const [code, message] of cases) {
      const button = screen.getByRole('button', { name: 'Vị trí hiện tại' });
      fireEvent.click(button);

      const busyButton = screen.getByRole('button', { name: 'Đang xác định vị trí…' });
      expect(busyButton).toBeDisabled();
      expect(busyButton).toHaveAttribute('aria-busy', 'true');

      failWith?.({ code } as GeolocationPositionError);

      expect(await screen.findByRole('status')).toHaveTextContent(message);
      const readyButton = screen.getByRole('button', { name: 'Vị trí hiện tại' });
      expect(readyButton).toBeEnabled();
      expect(readyButton).toHaveAttribute('aria-busy', 'false');
      expect(province).toBeEnabled();
      expect(street).toBeEnabled();
    }

    fireEvent.change(street, { target: { value: '99 Nguyễn Huệ' } });
    expect(street).toHaveValue('99 Nguyễn Huệ');
  });
});
