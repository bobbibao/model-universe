import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { PartnerPage } from '@/features/partner/pages/partner-page';
import type { Partner } from '@/features/partner/utils/partner';
import { SessionProvider } from '@/features/session/components/session-provider';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({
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
const APPLICATION = {
  ...{ legalName: 'Nguyễn An', displayName: 'Kệ Gundam', phone: '0900000001', pickupAddress: '1 Đường Thử' },
  ...{ experience: 'Bán 2 năm.', bankName: 'Vietcombank', bankAccount: '0000111222', accountHolder: 'Nguyễn An' },
};
const FILE = {
  ...{ id: 30, originalName: 'giay-to.png', mimeType: 'image/png', ownerUserId: 7, sha256: 'a', sizeBytes: 9 },
  createdAt: SENT_AT,
};
const partnerOf = (values: Partial<Partner> = {}): Partner => ({
  ...{ id: 4, userId: 7, version: 2, status: 'submitted', application: APPLICATION, evidence: [FILE] },
  ...{ bankEvidence: [], bankVerifiedAt: null, identityVerifiedAt: null, pendingBankChange: null },
  ...{ maxListings: null, maxListingValueVnd: null, events: [], createdAt: SENT_AT, updatedAt: SENT_AT },
  ...values,
});
const VERIFIED = partnerOf({
  ...{ status: 'verified', bankVerifiedAt: SENT_AT, identityVerifiedAt: SENT_AT, maxListings: 10 },
  maxListingValueVnd: 5_000_000,
});

const PROFILE = 'GET /api/v1/partners/application';
const APPLY = 'POST /api/v1/partners/application';
const ACTION = 'POST /api/v1/partners/application/4/actions';
const UPLOAD = {
  'POST /api/v1/uploads': {
    status: 201,
    body: { uploadId: '4b0f3f0e-0000-4000-8000-000000000001', url: 'https://files.example/a', headers: {} },
  },
  'PUT /a': {},
  'POST /api/v1/uploads/4b0f3f0e-0000-4000-8000-000000000001/complete': { status: 201, body: { id: 40 } },
};

const open = (answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, ...answers });
  renderPage(
    <SessionProvider>
      <PartnerPage locale="vi" />
      <ToastHost closeLabel="Đóng" />
    </SessionProvider>,
  );
  return api;
};
const write = (label: RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const press = async (name: string): Promise<void> => {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button);
};
const attach = async (label: RegExp, name: string): Promise<void> => {
  fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(['x'], name, { type: 'image/png' })] } });
  await screen.findByText(name);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('applying to sell', () => {
  it('shows who is not signed in how it works', async () => {
    open({ 'GET /api/v1/auth/me': refusal(401, 'signed_out') });
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=%2Fservices%2Fpartner',
    );
  });

  it('shows an error message with retry when the profile fails to load', async () => {
    let shouldFail = true;
    open({ [PROFILE]: () => (shouldFail ? { status: 500 } : { body: { partner: VERIFIED } }) });
    const alert = await screen.findByRole('alert');
    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { name: 'Kệ Gundam' })).toBeInTheDocument();
  });

  it('starts with what the account knows and sends a complete application', async () => {
    const { callsOf } = open({
      ...UPLOAD,
      [PROFILE]: { body: { partner: null } },
      [APPLY]: { status: 201, body: { partner: partnerOf() } },
    });
    expect(await screen.findByLabelText(/^Tên pháp lý/)).toHaveValue('Nguyễn An');
    expect(screen.getByLabelText(/^Số điện thoại/)).toHaveValue('0900000001');
    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();
    write(/^Tên gian hàng/, ' Kệ Gundam ');
    write(/^Địa chỉ gửi/, '1 Đường Thử');
    write(/^Kinh nghiệm/, 'Bán 2 năm.');
    write(/^Số tài khoản/, '0000 111 222');
    await attach(/^Ảnh giấy tờ/, 'moi.png');
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đồng ý xác minh/ }));
    // The browser asks for the name of the bank first.
    await press('Gửi');
    expect(callsOf(APPLY)).toHaveLength(0);
    write(/^Tên ngân hàng/, 'Vietcombank');
    await press('Gửi');
    expect(await screen.findByText(/^Shop đang xác minh hồ sơ/)).toBeInTheDocument();
    expect(callsOf(APPLY)).toEqual([{ application: APPLICATION, evidenceIds: [40], termsAccepted: true }]);
    // Only the last digits of the account stay on the page.
    expect(screen.getByText('•••• 1222')).toBeInTheDocument();
  });

  it('shows what the shop asks for, with the form and its files ready', async () => {
    const events = [
      { id: 1, action: 'submitted', details: {} },
      { id: 2, action: 'request_changes', details: { reason: 'Ảnh bị mờ.' } },
    ].map((event) => ({ ...event, actorUserId: 1, partnerId: 4, createdAt: SENT_AT }));
    const { callsOf } = open({
      [PROFILE]: { body: { partner: partnerOf({ status: 'changes_requested', events }) } },
      [ACTION]: { body: { partner: partnerOf({ version: 3 }) } },
    });
    expect(await screen.findByRole('note')).toHaveTextContent('Ảnh bị mờ.');
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đồng ý xác minh/ }));
    await press('Gửi');
    // Until the shop answers, the form is out of the way.
    await press('Sửa hồ sơ');
    expect(await screen.findByRole('form', { name: 'Hồ sơ đăng ký đối tác' })).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      {
        ...{ action: 'revise', expectedVersion: 2, application: APPLICATION, evidenceIds: [30] },
        termsAccepted: true,
      },
    ]);
  });
});

describe('a verified seller', () => {
  it('asks for another payout account with proof', async () => {
    const bank = { bankName: 'ACB', bankAccount: '999888777', accountHolder: 'NGUYEN AN' };
    const pendingBankChange = {
      ...{ bank, evidenceIds: [40], previousVerifiedAt: SENT_AT, reason: 'Đổi ngân hàng.', requestedAt: SENT_AT },
    };
    const { callsOf } = open({
      ...UPLOAD,
      [PROFILE]: { body: { partner: VERIFIED } },
      [ACTION]: { body: { partner: { ...VERIFIED, pendingBankChange } } },
    });
    expect(await screen.findByRole('link', { name: 'Quản lý hàng đăng bán' })).toBeInTheDocument();
    expect(screen.getByText(/^Hạn mức: 10 tin đăng.*5\.000\.000/)).toBeInTheDocument();
    write(/^Tên ngân hàng mới/, 'ACB');
    write(/^Số tài khoản ngân hàng mới/, '999 888 777');
    write(/^Chủ tài khoản mới/, 'NGUYEN AN');
    write(/^Lý do yêu cầu/, 'Đổi ngân hàng.');
    await attach(/^Ảnh xác minh/, 'so-tk.png');
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi yêu cầu thay đổi/ }));
    await press('Gửi');
    expect(await screen.findByText('ACB · •••• 8777 · NGUYEN AN')).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      {
        ...{ action: 'request_bank_change', expectedVersion: 2, bank, evidenceIds: [40], reason: 'Đổi ngân hàng.' },
        termsAccepted: true,
      },
    ]);
  });

  it('cannot close the store while a sale is open', async () => {
    const { callsOf } = open({
      [PROFILE]: { body: { partner: VERIFIED } },
      [ACTION]: refusal(409, 'PARTNER_OBLIGATIONS_OPEN'),
    });
    fireEvent.change(await screen.findByLabelText('Thao tác tài khoản'), { target: { value: 'request_close' } });
    write(/^Lý do đóng/, 'Nghỉ bán');
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi yêu cầu thay đổi/ }));
    await press('Gửi');
    expect(await screen.findByText(/Hãy hoàn tất các đơn bán/)).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      { action: 'request_close', expectedVersion: 2, reason: 'Nghỉ bán', termsAccepted: true },
    ]);
  });
});
