import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

afterEach(() => {
  vi.unstubAllGlobals();
});

const PRICE = {
  ...{ id: 4, changeId: 9, productId: 12, productName: 'RG 1/144 Nu Gundam', sku: 'MU-000012', state: 'open' },
  ...{ why: 'Hai shop khác bán 1,2 triệu', application: 'Claude', proposedFor: 'Lan Trần', isOutdated: false },
  ...{ createdAt: '2026-12-29T03:00:00Z', decidedBy: null, decidedAt: null },
  change: {
    kind: 'price',
    before: { sellingPriceVnd: 1_000_000, listPriceVnd: 1_100_000, buybackPriceVnd: null },
    after: { sellingPriceVnd: 1_200_000, listPriceVnd: 1_320_000, buybackPriceVnd: 700_000 },
  },
};
const STOCK = {
  ...{ ...PRICE, id: 5, changeId: 10, productId: 13, productName: 'MG Sazabi', isOutdated: true },
  change: { kind: 'stock', before: { stock: 3 }, after: { stock: 5 }, stockReason: 'count' },
};
const pageOf = (items: readonly object[]) => ({ body: { page: 1, perPage: 10, total: items.length, items } });

const open = (path: string, answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    'GET application-proposals': () => pageOf([PRICE, STOCK]),
    'POST application-proposals/4/approve': () => ({ status: 204 }),
    'POST application-proposals/5/reject': () => ({ status: 204 }),
    ...answers,
  });
  const { address } = openAdmin(path);
  return { sent: (call: string) => calls.filter((made) => made.call === call), user: userEvent.setup(), address };
};
const PAGE = '/ai/connections/proposals';
const APPROVE = 'POST application-proposals/4/approve';
const rowOf = async (name: RegExp) => {
  const table = await screen.findByRole('region', { name: 'Đề xuất từ ứng dụng' });
  return within(await within(table).findByRole('row', { name }));
};

it('shows what an application proposes, and approves it after a question', async () => {
  const { sent, user } = open(PAGE);
  const row = await rowOf(/Nu Gundam/);
  expect(row.getByText(/^Giá bán S: 1\.000\.000\s?₫ → 1\.200\.000\s?₫$/)).toBeVisible();
  expect(row.getByText(/^Giá thu mua: chưa có → 700\.000\s?₫$/)).toBeVisible();
  expect(row.getByText('Hai shop khác bán 1,2 triệu')).toBeVisible();
  expect(row.getByText(/thay Lan Trần/)).toBeVisible();

  await user.click(row.getByRole('button', { name: 'Duyệt: RG 1/144 Nu Gundam' }));
  expect(sent(APPROVE)).toEqual([]);
  const question = within(screen.getByRole('alertdialog'));
  expect(question.getByText(/Giá trên web: 1\.100\.000\s?₫ → 1\.320\.000\s?₫/)).toBeVisible();
  await user.click(question.getByRole('button', { name: 'Duyệt' }));
  expect(await screen.findByText('Đã duyệt: RG 1/144 Nu Gundam')).toBeInTheDocument();
  expect(sent(APPROVE)).toEqual([expect.objectContaining({ requestKey: expect.any(String) as string })]);
});

it('rejects one whose numbers are old, and does not offer to approve it', async () => {
  const { sent, user } = open(PAGE);
  const row = await rowOf(/Sazabi/);
  expect(row.getByText('Tồn kho: 3 → 5')).toBeVisible();
  expect(row.getByText('Số liệu đã đổi, không duyệt được')).toBeVisible();
  expect(row.getByRole('button', { name: 'Duyệt: MG Sazabi' })).toBeDisabled();
  await user.click(row.getByRole('button', { name: 'Từ chối: MG Sazabi' }));
  expect(await screen.findByText('Đã từ chối: MG Sazabi')).toBeInTheDocument();
  expect(sent('POST application-proposals/5/reject')).toHaveLength(1);
});

it('says why the server refuses, and reads the list again', async () => {
  const { sent, user } = open(PAGE, { [APPROVE]: () => refusal(409, 'PRICE_CHANGED') });
  await user.click((await rowOf(/Nu Gundam/)).getByRole('button', { name: /^Duyệt/ }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Duyệt' }));
  expect(await screen.findByText(/Giá vừa được người khác thay đổi/)).toBeVisible();
  expect(sent('GET application-proposals')).toHaveLength(2);
});

it('lists those of another state', async () => {
  const { sent, user, address } = open(PAGE);
  await user.click(await screen.findByRole('tab', { name: 'Đã duyệt' }));
  await vi.waitFor(() => {
    expect(address()).toBe(`${PAGE}?state=approved`);
  });
  expect(sent('GET application-proposals').at(-1)?.search).toContain('state=approved');
});

it('is linked from the inbox of the agent while something waits', async () => {
  open('/ai/inbox');
  expect(await screen.findByRole('link', { name: /^2 đề xuất giá hoặc tồn kho/ })).toHaveAttribute('href', PAGE);
});

it('leaves the inbox as it was when nothing waits', async () => {
  open('/ai/inbox', { 'GET application-proposals': () => pageOf([]) });
  expect(await screen.findByText(/^Không có đề xuất nào chờ duyệt\./)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /đề xuất giá hoặc tồn kho/ })).not.toBeInTheDocument();
});
