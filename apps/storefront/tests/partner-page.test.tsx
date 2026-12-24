import { ToastProvider } from '@mu/ui';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PartnerWorkspaceIsland } from '@/features/partner/islands/partner-workspace.island';
import type { Partner } from '@/features/partner/partner';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/services/partner',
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
    <ToastProvider>
      <SessionProvider>
        <PageTexts locale="vi" namespaces={['account', 'partner', 'refusals', 'requests']}>
          <PartnerWorkspaceIsland />
        </PageTexts>
      </SessionProvider>
    </ToastProvider>,
  );
  return api;
};
const write = (label: RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const attach = async (label: RegExp, name: string): Promise<void> => {
  fireEvent.change(screen.getByLabelText(label), { target: { files: [new File(['x'], name, { type: 'image/png' })] } });
  await screen.findByText(name);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('applying to sell', () => {
  it('starts with what the account knows and sends a complete application', async () => {
    const { callsOf } = open({
      ...UPLOAD,
      [PROFILE]: { body: { partner: null } },
      [APPLY]: { status: 201, body: { partner: partnerOf() } },
    });
    expect(await screen.findByLabelText(/^Tên pháp lý/)).toHaveValue('Nguyễn An');
    const submit = screen.getByRole('button', { name: 'Gửi hồ sơ' });
    expect(submit).toBeDisabled();
    write(/^Tên gian hàng/, ' Kệ Gundam ');
    write(/^Địa chỉ gửi/, '1 Đường Thử');
    write(/^Kinh nghiệm/, 'Bán 2 năm.');
    write(/^Số tài khoản/, '0000 111 222');
    await attach(/^Ảnh giấy tờ/, 'moi.png');
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đồng ý để shop xác minh/ }));
    fireEvent.click(submit);
    expect(await screen.findByText(/Hãy điền đủ thông tin/)).toBeInTheDocument();
    write(/^Ngân hàng nhận/, 'Vietcombank');
    fireEvent.click(submit);
    expect(await screen.findByText(/Shop đang xác minh hồ sơ và/)).toBeInTheDocument();
    expect(callsOf(APPLY)).toEqual([{ application: APPLICATION, evidenceIds: [40], termsAccepted: true }]);
    // Only the last digits of the account stay on the page.
    expect(screen.getByText('Vietcombank · •••• 1222 · Nguyễn An')).toBeInTheDocument();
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
    expect(await screen.findByText('Ảnh bị mờ.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi đồng ý để shop xác minh/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ đã sửa' }));
    expect(await screen.findByRole('button', { name: 'Sửa hồ sơ' })).toBeInTheDocument();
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
    const { callsOf } = open({
      ...UPLOAD,
      [PROFILE]: { body: { partner: VERIFIED } },
      [ACTION]: {
        body: {
          partner: {
            ...VERIFIED,
            pendingBankChange: {
              ...{ bank, evidenceIds: [40], previousVerifiedAt: SENT_AT, reason: 'Đổi ngân hàng.' },
              requestedAt: SENT_AT,
            },
          },
        },
      },
    });
    expect(await screen.findByRole('link', { name: 'Quản lý tin đăng' })).toBeInTheDocument();
    expect(screen.getByText(/10 tin đăng, tối đa 5\.000\.000/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đổi tài khoản nhận tiền' }));
    await screen.findByRole('dialog');
    write(/^Ngân hàng nhận/, 'ACB');
    write(/^Số tài khoản/, '999 888 777');
    write(/^Tên chủ tài khoản/, 'NGUYEN AN');
    write(/^Lý do đổi/, 'Đổi ngân hàng.');
    await attach(/^Ảnh xác minh/, 'so-tk.png');
    fireEvent.click(screen.getByRole('checkbox', { name: /Tôi yêu cầu thay đổi/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu đổi tài khoản' }));
    expect(await screen.findByText('ACB · •••• 8777 · NGUYEN AN')).toBeInTheDocument();
    expect(callsOf(ACTION)).toEqual([
      {
        ...{ action: 'request_bank_change', expectedVersion: 2, bank, evidenceIds: [40], reason: 'Đổi ngân hàng.' },
        termsAccepted: true,
      },
    ]);
  });

  it('cannot close the store while a sale is open', async () => {
    open({ [PROFILE]: { body: { partner: VERIFIED } }, [ACTION]: refusal(409, 'PARTNER_OBLIGATIONS_OPEN') });
    fireEvent.click(await screen.findByRole('button', { name: 'Đóng gian hàng' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.change(within(dialog).getByLabelText(/^Lý do đóng/), { target: { value: 'Nghỉ bán' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng gian hàng' }));
    await waitFor(() => {
      expect(screen.getByText(/Hãy hoàn tất các đơn bán/)).toBeInTheDocument();
    });
  });
});
