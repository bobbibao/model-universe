import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Listing, ListingGuarantees, Partner, PartnerQueue } from '../src/features/partners/utils/partner';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const AT = '2026-12-23T08:00:00.000Z';

const partnerQueueOf = (values: Partial<PartnerQueue> = {}): PartnerQueue => ({
  count: 1,
  summary: { submitted: 1, verified: 2 },
  listings: { '11': { review: 1, published: 2 } },
  rows: [
    {
      id: 11,
      userId: 40,
      displayName: 'Mecha Corner',
      status: 'submitted',
      version: 2,
      identityVerifiedAt: null,
      bankVerifiedAt: null,
      isBankChangePending: false,
      maxListings: null,
      maxListingValueVnd: null,
      createdAt: AT,
      updatedAt: AT,
    },
  ],
  ...values,
});

const partnerOf = (values: Partial<Partner> = {}): Partner => ({
  id: 11,
  userId: 40,
  status: 'submitted',
  version: 2,
  identityVerifiedAt: null,
  bankVerifiedAt: null,
  maxListings: null,
  maxListingValueVnd: null,
  createdAt: AT,
  updatedAt: AT,
  account: { id: 40, name: 'Minh Lê', email: 'minh@shop.example', phone: '0900000011' },
  application: {
    displayName: 'Mecha Corner',
    legalName: 'Lê Văn Minh',
    phone: '0900000011',
    pickupAddress: '12 Quang Trung, Gò Vấp',
    experience: '3 năm chơi Gunpla',
    bankName: 'ACB',
    bankAccount: '123456789',
    accountHolder: 'LE VAN MINH',
  },
  pendingBankChange: null,
  evidence: [
    {
      id: 70,
      ownerUserId: 40,
      originalName: 'cccd.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 12000,
      sha256: 'abc',
      createdAt: AT,
    },
  ],
  bankEvidence: [],
  events: [{ id: 1, partnerId: 11, actorUserId: 40, action: 'applied', details: {}, createdAt: AT }],
  ...values,
});

const listingOf = (values: Partial<Listing> = {}): Listing => ({
  id: 21,
  partnerId: 11,
  sku: 'MU-P-21',
  name: 'MG Sazabi Ver.Ka',
  brandName: 'Bandai',
  modelCode: 'MSN-04',
  categoryId: 1,
  scale: '1/100',
  condition: 'preowned',
  assemblyState: 'unassembled',
  boxCondition: 'Hộp đẹp 95%',
  description: 'Full runner nguyên seal.',
  descriptionVi: null,
  descriptionEn: null,
  dimensions: null,
  weight: null,
  includedAccessories: ['Decal nước'],
  defects: [],
  priceVnd: 2_200_000,
  stock: 1,
  dispatchDays: 2,
  status: 'review',
  version: 3,
  imageUrl: '/uploads/sazabi.webp',
  photos: [
    {
      id: 90,
      ownerUserId: 40,
      originalName: 'front.jpg',
      url: '/uploads/sazabi.webp',
      sha256: 'def',
      publicationConsentAt: AT,
    },
  ],
  seller: {
    partnerId: 11,
    status: 'verified',
    maxListings: 10,
    maxListingValueVnd: 5_000_000,
    account: { id: 40, name: 'Minh Lê', email: 'minh@shop.example', phone: '0900000011' },
  },
  events: [
    {
      id: 1,
      listingId: 21,
      partnerId: 11,
      actorUserId: 40,
      action: 'submitted',
      version: 3,
      details: {},
      createdAt: AT,
    },
  ],
  ...values,
});

const guaranteeDetailOf = (values: Partial<ListingGuarantees> = {}): ListingGuarantees => ({
  listingId: 21,
  listingVersion: 3,
  isPolicyRequired: false,
  quote: null,
  transfer: { guaranteeId: 50, amountVnd: 440_000, memo: 'MU-G50', account: null },
  guarantees: [
    {
      id: 50,
      listingId: 21,
      partnerId: 11,
      listingVersion: 3,
      acceptedByUserId: 40,
      createdAt: AT,
      isCancelled: false,
      heldVnd: 0,
      terms: {
        policyId: 1,
        policyVersion: 2,
        productValueVnd: 2_200_000,
        requiredVnd: 440_000,
        priceVnd: 2_200_000,
        quantity: 1,
        sku: 'MU-P-21',
        acceptedAt: AT,
        settings: {},
        bank: { bankName: 'ACB', bankAccount: '123456789', accountHolder: 'LE VAN MINH' },
      },
      transfers: [],
    },
  ],
  ...values,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('partners directory and review', () => {
  it('lists partners, omits unset filters, and filters by status card', async () => {
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET partners': () => ({ body: partnerQueueOf() }),
    });
    const user = userEvent.setup();
    openAdmin('/partners');

    expect(await screen.findByRole('link', { name: 'Mecha Corner' })).toHaveAttribute('href', '/partners/11');
    expect(calls.find(({ call }) => call === 'GET partners')?.search).toBe('?offset=0');

    await user.click(screen.getByRole('button', { name: /Chờ duyệt/ }));
    await waitFor(() => {
      expect(calls.findLast(({ call }) => call === 'GET partners')?.search).toContain('status=submitted');
    });
  });

  it('verifies a submitted partner with limits and both verification checks, and reports stale version refusals', async () => {
    let attempts = 0;
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET partners/11': () => ({ body: partnerOf() }),
      'POST partners/11/actions': () => {
        attempts += 1;
        if (attempts === 1) return refusal(409, 'PARTNER_STATE_CHANGED');
        return { body: partnerOf({ status: 'verified', version: 3 }) };
      },
    });
    const user = userEvent.setup();
    openAdmin('/partners/11');

    expect(await screen.findByRole('link', { name: 'cccd.jpg' })).toHaveAttribute('href', '/api/v1/files/70');
    await user.click(screen.getByRole('combobox', { name: /Thao tác/ }));
    await user.click(await screen.findByRole('option', { name: 'Xác minh và cấp hạn mức' }));
    await user.type(screen.getByLabelText(/Số tin tối đa/), '15');
    await user.type(screen.getByLabelText(/Giá trị tối đa mỗi tin/), '5000000');
    const checks = screen.getAllByRole('checkbox');
    for (const check of checks) await user.click(check);
    await user.type(screen.getByLabelText(/Lý do/), 'Hồ sơ đầy đủ và khớp tài khoản.');
    await user.click(screen.getByRole('button', { name: 'Lưu quyết định' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/vừa thay đổi/);
    await user.click(screen.getByRole('button', { name: 'Lưu quyết định' }));
    expect(await screen.findByText('Đã lưu quyết định hồ sơ đối tác.')).toBeInTheDocument();

    expect(calls.find(({ call }) => call === 'POST partners/11/actions')?.body).toEqual({
      action: 'verify',
      expectedVersion: 2,
      maxListings: 15,
      maxListingValueVnd: 5_000_000,
      identityVerified: true,
      bankVerified: true,
      reason: 'Hồ sơ đầy đủ và khớp tài khoản.',
    });
  });

  it('redirects staff away from partners without making writes', async () => {
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('STAFF') }),
      'GET orders': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }),
    });
    const { address } = openAdmin('/partners');
    await waitFor(() => {
      expect(address()).toBe('/orders');
    });
    expect(calls.filter(({ call }) => isWrite(call))).toHaveLength(0);
  });

  it('shows empty history text and clears stale decision errors when switching actions', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET partners/11': () => ({ body: partnerOf({ events: [] }) }),
      'POST partners/11/actions': () => refusal(409, 'PARTNER_STATE_CHANGED'),
    });
    const user = userEvent.setup();
    openAdmin('/partners/11');

    expect(await screen.findByText('Chưa có lịch sử xử lý nào.')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /Thao tác/ }));
    await user.click(await screen.findByRole('option', { name: 'Từ chối hồ sơ' }));
    await user.type(screen.getByLabelText(/Lý do/), 'Thiếu giấy tờ');
    await user.click(screen.getByRole('button', { name: 'Lưu quyết định' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/vừa thay đổi/);

    await user.click(screen.getByRole('combobox', { name: /Thao tác/ }));
    await user.click(await screen.findByRole('option', { name: 'Yêu cầu bổ sung hồ sơ' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('partner listings and guarantee', () => {
  it('lists partner listings and opens one to moderate and record guarantee with Idempotency-Key retry', async () => {
    let transferAttempts = 0;
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET partner-listings': () => ({
        body: {
          count: 1,
          rows: [
            {
              id: 21,
              partnerId: 11,
              partnerName: 'Mecha Corner',
              sku: 'MU-P-21',
              name: 'MG Sazabi Ver.Ka',
              imageUrl: '/uploads/sazabi.webp',
              condition: 'preowned',
              priceVnd: 2_200_000,
              stock: 1,
              dispatchDays: 2,
              status: 'review',
              version: 3,
            },
          ],
        },
      }),
      'GET partner-listings/21': () => ({ body: listingOf() }),
      'GET partner-listings/21/guarantee': () => ({ body: guaranteeDetailOf() }),
      'POST partner-listings/21/actions': () => ({ body: listingOf({ status: 'approved', version: 4 }) }),
      'POST partner-listings/21/guarantee': () => {
        transferAttempts += 1;
        if (transferAttempts === 1) return refusal(409, 'PAYMENT_REFERENCE_REUSED');
        return { body: guaranteeDetailOf() };
      },
    });
    const user = userEvent.setup();
    openAdmin('/partner-listings');

    await user.click(await screen.findByRole('link', { name: 'MG Sazabi Ver.Ka' }));
    expect(await screen.findByText('MU-G50')).toBeInTheDocument();

    // Moderate listing (approve)
    await user.click(screen.getByRole('combobox', { name: /Thao tác/ }));
    await user.click(await screen.findByRole('option', { name: 'Duyệt tin đăng' }));
    await user.click(screen.getByLabelText(/ảnh thật sản phẩm/));
    await user.click(screen.getByLabelText(/mô tả, tình trạng/));
    await user.type(screen.getByLabelText(/Lý do \/ Ghi chú/), 'Ảnh thật rõ ràng.');
    await user.click(screen.getByRole('button', { name: 'Lưu kiểm duyệt' }));

    await waitFor(() => {
      expect(calls.find(({ call }) => call === 'POST partner-listings/21/actions')?.body).toEqual({
        action: 'approve',
        expectedVersion: 3,
        actualPhotosVerified: true,
        descriptionVerified: true,
        reason: 'Ảnh thật rõ ràng.',
      });
    });

    // Record guarantee receipt with refusal + retry reusing the same Idempotency-Key
    await user.type(screen.getByLabelText(/Mã giao dịch ngân hàng/), 'FT-GUAR-50');
    await user.type(screen.getByLabelText(/Ghi chú đối chiếu/), 'Đã nhận sao kê ACB');
    await user.click(screen.getByLabelText(/sao kê ngân hàng của cửa hàng/));
    const sendTransfer = screen.getByRole('button', { name: 'Ghi nhận đã nhận tiền' });
    await user.click(sendTransfer);

    expect(await screen.findByRole('alert')).toHaveTextContent(/đã được ghi nhận cho một khoản khác/);
    await user.click(sendTransfer);
    expect(await screen.findByText('Đã ghi nhận nhận tiền đảm bảo.')).toBeInTheDocument();

    const posts = calls.filter(({ call }) => call === 'POST partner-listings/21/guarantee');
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toEqual({
      guaranteeId: 50,
      kind: 'receipt',
      amountVnd: 440_000,
      externalReference: 'FT-GUAR-50',
      reason: 'Đã nhận sao kê ACB',
      moneyVerified: true,
      bankVerified: false,
    });
    expect(posts[0]?.requestKey).toBeTruthy();
    expect(posts[1]?.requestKey).toBe(posts[0]?.requestKey);
  });

  it('puts an approved listing on sale once its guarantee is here', async () => {
    let heldVnd = 0;
    const calls = stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET partner-listings/21': () => ({ body: listingOf({ status: 'approved', version: 4 }) }),
      'GET partner-listings/21/guarantee': () => {
        const detail = guaranteeDetailOf();
        return { body: { ...detail, guarantees: detail.guarantees.map((one) => ({ ...one, heldVnd })) } };
      },
      'POST partner-listings/21/actions': () => ({ body: listingOf({ status: 'published', version: 5 }) }),
    });
    const user = userEvent.setup();
    const choosePublish = async (): Promise<HTMLElement> => {
      await user.click(await screen.findByRole('combobox', { name: /Thao tác/ }));
      await user.click(await screen.findByRole('option', { name: 'Đăng bán trên cửa hàng' }));
      return screen.getByRole('button', { name: 'Lưu kiểm duyệt' });
    };
    openAdmin('/partner-listings/21');
    expect(await choosePublish()).toBeDisabled();
    expect(screen.getByText(/chưa ghi nhận tiền đảm bảo/)).toBeInTheDocument();
    cleanup();

    heldVnd = 440_000;
    openAdmin('/partner-listings/21');
    const save = await choosePublish();
    await user.type(screen.getByLabelText(/Lý do \/ Ghi chú/), 'Đủ ký quỹ');
    await user.click(save);
    await waitFor(() => {
      expect(calls.find(({ call }) => call === 'POST partner-listings/21/actions')?.body).toEqual({
        ...{ action: 'publish', expectedVersion: 4, reason: 'Đủ ký quỹ' },
      });
    });
  });

  it('renders Vietnamese label for bank_review_requested in listing history', async () => {
    stubAdminApi({
      'GET me': () => ({ body: signedIn('ADMIN') }),
      'GET partner-listings/21': () => ({
        body: listingOf({
          events: [
            {
              id: 2,
              listingId: 21,
              partnerId: 11,
              actorUserId: 40,
              action: 'bank_review_requested',
              version: 3,
              details: {},
              createdAt: AT,
            },
          ],
        }),
      }),
      'GET partner-listings/21/guarantee': () => ({ body: guaranteeDetailOf({ guarantees: [], transfer: null }) }),
    });
    openAdmin('/partner-listings/21');

    expect(await screen.findByText('Ẩn tin vì đối tác yêu cầu đổi tài khoản nhận tiền')).toBeInTheDocument();
    expect(screen.queryByText('bank_review_requested')).not.toBeInTheDocument();
  });
});
