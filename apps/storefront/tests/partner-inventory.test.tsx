import { ToastProvider } from '@mu/ui';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PartnerInventoryIsland } from '@/features/partner/islands/partner-inventory.island';
import type { Guarantee, Guarantees, Listing } from '@/features/partner/listing';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const navigation = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(navigation.search) }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/partner/inventory',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  Link: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly href: string; readonly children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const SENT_AT = '2026-12-24T03:00:00.000Z';
const PARTNER = {
  ...{ id: 4, userId: 7, version: 2, status: 'verified', application: {}, evidence: [], bankEvidence: [], events: [] },
  ...{ maxListings: 10, maxListingValueVnd: 5_000_000 },
};
const photoOf = (id: number) => ({
  ...{
    id,
    ownerUserId: 7,
    url: `/uploads/${String(id)}.png`,
    sha256: String(id),
    originalName: `anh-${String(id)}.png`,
  },
  publicationConsentAt: SENT_AT,
});
const eventOf = (id: number, action: string, details = {}) => ({
  ...{ id, action, details, listingId: 9, partnerId: 4, actorUserId: 7, version: id, createdAt: SENT_AT },
});
const listingOf = (values: Partial<Listing> = {}): Listing => ({
  ...{ id: 9, partnerId: 4, sku: 'MU-P4-9', name: 'MG Sazabi', imageUrl: '/uploads/1.png', priceVnd: 1_500_000 },
  ...{ stock: 2, condition: 'new', status: 'draft', version: 3, dispatchDays: 3, brandName: 'Bandai' },
  ...{ modelCode: 'MG-SAZ', scale: '1/100', description: 'Nguyên seal.', descriptionEn: null, descriptionVi: null },
  ...{ assemblyState: 'unassembled', boxCondition: 'Còn hộp', includedAccessories: ['Đế'], defects: [], categoryId: 1 },
  ...{ weight: '1 kg', dimensions: null, photos: [photoOf(1)], events: [eventOf(1, 'created')] },
  ...values,
});
const NO_GUARANTEE: Guarantees = {
  ...{ listingId: 9, listingVersion: 3, quote: null, isPolicyRequired: false, guarantees: [], transfer: null },
};
const QUOTE = {
  ...{ productValueVnd: 3_000_000, requiredVnd: 300_000, policyId: 1, policyVersion: 2 },
  settings: { guaranteeRounding: 'nearest' },
};
const ACCEPTED: Guarantee = {
  ...{ id: 12, listingId: 9, partnerId: 4, listingVersion: 3, acceptedByUserId: 7, createdAt: SENT_AT },
  terms: {
    ...QUOTE,
    ...{ priceVnd: 1_500_000, quantity: 2, sku: 'MU-P4-9', acceptedAt: SENT_AT },
    bank: { bankName: 'ACB', bankAccount: '0000111222', accountHolder: 'AN NGUYEN' },
  },
  ...{ isCancelled: false, heldVnd: 0, transfers: [] },
};

const ME = 'GET /api/v1/auth/me';
const PROFILE = 'GET /api/v1/partners/application';
const LISTINGS = 'GET /api/v1/partners/listings';
const CREATE = 'POST /api/v1/partners/listings';
const PHOTOS = 'POST /api/v1/partners/listings/photos';
const LISTING = 'GET /api/v1/partners/listings/9';
const ACTION = 'POST /api/v1/partners/listings/9/actions';
const GUARANTEE = 'GET /api/v1/partners/listings/9/guarantee';
const SETTLE = 'POST /api/v1/partners/listings/9/guarantee';

const open = (search: string, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  navigation.search = search;
  const api = fakeVisitorApi({
    [ME]: { body: { user: ACCOUNT } },
    [PROFILE]: { body: { partner: PARTNER } },
    'GET /api/v1/categories': { body: [{ id: 1, name: 'Gunpla', slug: 'gunpla', productCount: 0 }] },
    [GUARANTEE]: { body: NO_GUARANTEE },
    ...answers,
  });
  renderPage(
    <ToastProvider>
      <SessionProvider>
        <PageTexts
          locale="vi"
          namespaces={['account', 'partnerGuarantee', 'partnerListings', 'payment', 'refusals', 'requests']}
        >
          <PartnerInventoryIsland />
        </PageTexts>
      </SessionProvider>
    </ToastProvider>,
  );
  return api;
};
const write = (label: RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const confirm = async (name: string): Promise<void> => {
  press(name);
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name }));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('what a partner has for sale', () => {
  it('lists it with the limits of the shop', async () => {
    open('', { [LISTINGS]: { body: { rows: [listingOf(), listingOf({ id: 8, status: 'hidden' })], count: 2 } } });

    await screen.findByText('Hàng của bạn (2)');
    screen.getByText(/đang dùng 1\/10 tin đăng/);
    expect(screen.getAllByRole('link', { name: /MG Sazabi/ })[0]?.getAttribute('href')).toBe(
      '/partner/inventory?tin=9',
    );
    screen.getByRole('link', { name: 'Tạo sản phẩm đăng bán' });
  });

  it('sends a visitor without a verified profile to the verification', async () => {
    open('tin=moi', { [PROFILE]: { body: { partner: null } } });

    await screen.findByText(/Cần tài khoản đối tác đã xác minh/);
    expect(screen.queryByLabelText(/^Tên mô hình/)).toBeNull();
  });

  it('takes pictures only with the consent to publish them, and sends nothing before every field is filled', async () => {
    const api = open('tin=moi', {
      [PHOTOS]: { body: [photoOf(1)] },
    });

    await screen.findByLabelText(/^Tên mô hình/);
    const pictures = screen.getByLabelText(/^Ảnh sản phẩm/);
    expect((pictures as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/^Tôi sở hữu ảnh/));
    fireEvent.change(pictures, { target: { files: [new File(['x'], 'anh-1.png', { type: 'image/png' })] } });
    await screen.findByText('Ảnh bìa');
    fireEvent.click(screen.getByLabelText(/^Tôi xác nhận đúng mẫu/));
    press('Lưu bản nháp');
    await screen.findByText(/^Hãy điền đủ các mục bắt buộc/);
    expect(api.callsOf(CREATE)).toHaveLength(0);
  });
});

describe('one listing', () => {
  it('is edited at the version and the stock the seller saw, and keeps what the form does not show', async () => {
    const changed = listingOf({ version: 4, priceVnd: 1_400_000 });
    let current = listingOf();
    const api = open('tin=9', {
      [LISTING]: () => ({ body: current }),
      [ACTION]: () => {
        current = changed;
        return { body: changed };
      },
    });

    await screen.findByText('Lịch sử đăng bán');
    press('Sửa thông tin đăng bán');
    write(/^Đơn giá/, '1400000');
    write(/^Phần thiếu/, 'Xước khiên\n\n Thiếu tay ');
    fireEvent.click(screen.getByLabelText(/^Tôi xác nhận đúng mẫu/));
    press('Lưu bản nháp');

    await screen.findByText(/1\.400\.000/);
    expect(api.callsOf(ACTION)).toEqual([
      expect.objectContaining({
        ...{ action: 'edit', expectedVersion: 3, expectedStock: 2, stock: 2, priceVnd: 1_400_000, weight: '1 kg' },
        ...{
          defects: ['Xước khiên', 'Thiếu tay'],
          includedAccessories: ['Đế'],
          photoIds: [1],
          conditionConfirmed: true,
        },
      }),
    ]);
  });

  it('shows the new stock when something was sold while the form was open', async () => {
    let current = listingOf();
    const api = open('tin=9', {
      [LISTING]: () => ({ body: current }),
      [ACTION]: () => {
        current = listingOf({ stock: 1 });
        return refusal(409, 'STOCK_CHANGED');
      },
    });

    await screen.findByText('Lịch sử đăng bán');
    press('Sửa thông tin đăng bán');
    write(/^Số lượng có sẵn/, '5');
    fireEvent.click(screen.getByLabelText(/^Tôi xác nhận đúng mẫu/));
    press('Lưu bản nháp');

    await screen.findByText(/^Số lượng vừa thay đổi vì có khách mua/);
    expect(screen.getByLabelText<HTMLInputElement>(/^Số lượng có sẵn/).value).toBe('1');
    expect(api.callsOf(ACTION)).toHaveLength(1);
  });

  it('goes to the review, and shows what the shop asked for', async () => {
    const events = [eventOf(1, 'created'), eventOf(2, 'reject', { reason: 'Chụp mặt sau.' }), eventOf(3, 'edited')];
    const api = open('tin=9', {
      [LISTING]: { body: listingOf({ status: 'rejected', events }) },
      [ACTION]: { body: listingOf({ status: 'review' }) },
    });

    expect((await screen.findByText('Shop cần bạn chỉnh sửa')).closest('[role=alert]')?.textContent).toContain(
      'Chụp mặt sau.',
    );
    await confirm('Gửi kiểm duyệt');
    await waitFor(() => {
      expect(api.callsOf(ACTION)).toEqual([{ action: 'submit', expectedVersion: 3 }]);
    });
  });

  it('accepts the guarantee at the amount the page showed, then says where the money goes', async () => {
    let guarantees: Guarantees = { ...NO_GUARANTEE, quote: QUOTE };
    const account = { bankName: 'MB', accountNumber: '0123', accountHolder: 'SHOP' };
    const accepted: Guarantees = {
      ...NO_GUARANTEE,
      guarantees: [ACCEPTED],
      transfer: { guaranteeId: 12, amountVnd: 300_000, memo: 'KQ12', account },
    };
    const api = open('tin=9', {
      [LISTING]: { body: listingOf({ status: 'approved' }) },
      [GUARANTEE]: () => ({ body: guarantees }),
      [SETTLE]: () => {
        guarantees = accepted;
        return { body: accepted };
      },
    });

    await screen.findByText(/300\.000/);
    const accept = screen.getByRole('button', { name: 'Chấp nhận điều khoản ký quỹ' });
    expect((accept as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/^Tôi chấp nhận đúng số tiền/));
    fireEvent.click(accept);

    await screen.findByText('KQ12');
    expect(api.callsOf(SETTLE)).toEqual([
      { action: 'accept', expectedVersion: 3, policyVersion: 2, requiredVnd: 300_000, termsAccepted: true },
    ]);
    // The goods stay as they are while the terms are open.
    expect(screen.queryByRole('button', { name: 'Sửa thông tin đăng bán' })).toBeNull();
    await confirm('Rút điều khoản chưa thanh toán');
    await waitFor(() => {
      expect(api.callsOf(SETTLE)).toContainEqual({ action: 'cancel', guaranteeId: 12 });
    });
  });
});
