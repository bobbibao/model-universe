import { ToastProvider } from '@mu/ui';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { TradeInSection } from '@/features/trade-in/components/trade-in-section';
import type { TradeInService } from '@/features/trade-in/trade-in';
import { renderPage } from './render-page';
import { buybackOf, DECIDED_TRADE, pawnOf, QUOTED_PAWN, RUNNING_PAWN } from './trade-in-fixtures';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const address = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/services/sell',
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

const SIGNED_IN = { 'GET /api/v1/auth/me': { body: { user: ACCOUNT } } };
const FAMILY = {
  ...{ id: 3, name: 'HG Aerial', brandName: 'Bandai', modelCode: 'HG-AERIAL', scale: '1/144', imageUrl: null },
};
const CHOICES = {
  'GET /api/v1/model-families': { body: [FAMILY] },
  'GET /api/v1/condition-nodes': { body: [] },
  'GET /api/v1/products': {
    body: { items: [{ id: 8, name: 'CD-08', imageUrl: '/uploads/b.webp', listPriceVnd: 900_000, partnerId: null }] },
  },
  'POST /api/v1/buyback/estimate': { body: { estimate: buybackOf().estimate } },
};
const LIST = 'GET /api/v1/buyback';
const SEND = 'POST /api/v1/buyback';
const ACTION = 'POST /api/v1/buyback/5/actions';
const PAWN_ACTION = 'POST /api/v1/pawn/9/actions';

const open = (service: TradeInService, search: string, answers: Parameters<typeof fakeVisitorApi>[0]) => {
  address.search = search;
  const api = fakeVisitorApi({ ...SIGNED_IN, ...answers });
  renderPage(
    <ToastProvider>
      <SessionProvider>
        <TradeInSection locale="vi" service={service} />
      </SessionProvider>
    </ToastProvider>,
  );
  return api;
};
const press = async (name: string | RegExp): Promise<void> => {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button);
};
const confirm = async (label: string, reason?: [RegExp, string]): Promise<void> => {
  await press(label);
  const dialog = await screen.findByRole('alertdialog');
  if (reason) fireEvent.change(within(dialog).getByLabelText(reason[0]), { target: { value: reason[1] } });
  fireEvent.click(within(dialog).getByRole('button', { name: label }));
};

/** The storage answers every upload with the next file. */
const fakeUploads = () => {
  let id = 40;
  return {
    'POST /api/v1/uploads': () => ({
      status: 201,
      body: { uploadId: '4b0f3f0e-0000-4000-8000-000000000001', url: 'https://files.example/a', headers: {} },
    }),
    'PUT /a': {},
    'POST /api/v1/uploads/4b0f3f0e-0000-4000-8000-000000000001/complete': () => ({ status: 201, body: { id: id++ } }),
  };
};
const addPhotos = async (label: RegExp, count: number): Promise<void> => {
  for (let index = 1; index <= count; index++) {
    const name = `anh-${String(index)}.png`;
    fireEvent.change(screen.getByLabelText(label), {
      target: { files: [new File(['x'], name, { type: 'image/png' })] },
    });
    await screen.findByText(name);
    await waitFor(() => {
      expect(screen.getByLabelText(label)).toBeEnabled();
    });
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a pawn contract', () => {
  const CONTRACT = 'GET /api/v1/pawn/9';

  it('accepts the loan only with both conditions', async () => {
    const { callsOf } = open('pawn', 'yeucau=9', {
      [CONTRACT]: { body: pawnOf(QUOTED_PAWN) },
      [PAWN_ACTION]: { body: pawnOf({ ...QUOTED_PAWN, status: 'accepted', version: 3 }) },
    });
    expect(await screen.findByText('229.746 ₫')).toBeInTheDocument();
    const accept = screen.getByRole('button', { name: 'Chấp nhận điều khoản' });
    fireEvent.click(screen.getByRole('checkbox', { name: /đúng tiền cầm/ }));
    expect(accept).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /điều kiện xử lý/ }));
    fireEvent.click(accept);
    expect(await screen.findByRole('region', { name: 'Hợp đồng đã ký' })).toBeInTheDocument();
    expect(callsOf(PAWN_ACTION)).toEqual([
      { action: 'accept', expectedVersion: 2, termsAccepted: true, disposalTermsAccepted: true },
    ]);
  });

  it('shows what redeeming costs, and asks for whole days more', async () => {
    const { callsOf } = open('pawn', 'yeucau=9', {
      [CONTRACT]: { body: pawnOf(RUNNING_PAWN) },
      [PAWN_ACTION]: {
        body: pawnOf({
          ...RUNNING_PAWN,
          extensionRequest: {
            ...{ proposedDueAt: '2027-02-02T03:00:00.000Z', reason: 'Chờ lương', creditDueVnd: 7_000 },
            creditReceivedVnd: 2_000,
          },
        }),
      },
    });
    expect((await screen.findAllByText('213.169 ₫')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText(/^Ngày đáo hạn mới/), { target: { value: '2027-02-02' } });
    fireEvent.change(screen.getByLabelText(/^Lý do gia hạn/), { target: { value: 'Chờ lương' } });
    await press('Yêu cầu gia hạn');
    // Only what is still missing of the prepaid interest.
    expect(await screen.findByText('5.000 ₫')).toBeInTheDocument();
    expect(callsOf(PAWN_ACTION)).toEqual([
      {
        ...{ action: 'request_extension', expectedVersion: 2, details: 'Chờ lương' },
        proposedDueAt: '2027-02-02T03:00:00.000Z',
      },
    ]);
  });

  it('changes nothing about the unit while the shop checks', async () => {
    open('pawn', 'yeucau=9', { [CONTRACT]: { body: pawnOf({ ...RUNNING_PAWN, governance: { disputed: true } }) } });
    expect(await screen.findByText(/Hợp đồng đang được kiểm tra/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yêu cầu gia hạn' })).not.toBeInTheDocument();
  });

  it('agrees to a settlement with the signed copy and the account for the surplus', async () => {
    const statement = {
      ...{ agreementText: 'Phụ lục thử.', asOf: '2027-02-01T03:00:00.000Z', costs: [], interestAppliedVnd: 20_000 },
      ...{ interestVnd: 20_000, netProceedsVnd: 400_000, orderId: 1, orderItemId: 1, payoutAccount: null },
      ...{ previousProceedsVnd: 0, principalAppliedVnd: 210_000, receiptId: 1, receiptReference: 'FT1' },
      ...{ refundIds: [], remainingVnd: 0, signatureEvidenceIds: [], status: 'offered' as const },
      ...{ rule: 'documented_costs_principal_interest_surplus_v1' as const, surplusVnd: 170_000 },
    };
    const decision = 'POST /api/v1/pawn/9/disposal/decision';
    const { callsOf } = open('pawn', 'yeucau=9', {
      ...fakeUploads(),
      [CONTRACT]: { body: pawnOf({ ...QUOTED_PAWN, status: 'disposed', disposalStatement: statement }) },
      [decision]: { body: pawnOf({ status: 'disposed', disposalStatement: { ...statement, status: 'accepted' } }) },
    });
    await screen.findByText('170.000 ₫');
    await addPhotos(/^Ảnh phụ lục đã ký/, 1);
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    await press('Đồng ý phụ lục đã ký');
    expect(await screen.findByText(/Hãy điền đủ ngân hàng/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Số tài khoản/), { target: { value: '0000 000 000' } });
    fireEvent.change(screen.getByLabelText(/^Tên chủ tài khoản/), { target: { value: 'AN NGUYEN' } });
    fireEvent.change(screen.getByLabelText(/^Ngân hàng nhận/), { target: { value: 'Vietcombank' } });
    await press('Đồng ý phụ lục đã ký');
    expect(await screen.findByText(/Bạn đã đồng ý phụ lục này/)).toBeInTheDocument();
    expect(callsOf(decision)).toEqual([
      {
        ...{ decision: 'accept', expectedVersion: 2, termsAccepted: true, costsAccepted: true },
        ...{ accrualAcknowledged: true, evidenceIds: [40] },
        payoutAccount: { bankName: 'Vietcombank', accountNumber: '0000000000', holderName: 'AN NGUYEN' },
      },
    ]);
  });
});
