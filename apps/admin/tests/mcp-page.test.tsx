import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

vi.mock('react-apexcharts', () => ({ default: () => <p>biểu đồ</p> }));
afterEach(() => {
  vi.unstubAllGlobals();
});

const toolOf = (name: string, isOn = true) => ({
  ...{ name, title: name, description: '', isOn, calls: 1200, errors: 1, blocked: 3 },
});
const VIEW = {
  ...{ isOn: true, messageLimit: 600, version: 4, minMessageLimit: 30, maxMessageLimit: 600 },
  address: 'https://shop.example/api/mcp',
  tools: [toolOf('search_products'), toolOf('get_product', false)],
  days: [{ day: '2026-12-25', calls: 2400, errors: 2, blocked: 6 }],
};

const openPage = (answers: Parameters<typeof stubAdminApi>[0] = {}) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'GET mcp': () => ({ body: VIEW }),
    'PUT mcp': () => ({ body: VIEW }),
    ...answers,
  });
  openAdmin('/ai/mcp');
  const sent = () => calls.filter(({ call }) => call === 'PUT mcp').map(({ body }) => body);
  return { sent, user: userEvent.setup() };
};

it('closes the door, a tool, or lowers the limit, each against the version on the screen', async () => {
  const { sent, user } = openPage();
  const table = within(await screen.findByRole('region', { name: 'Các công cụ' }));
  expect(table.getByRole('row', { name: /^Tìm sản phẩm.*1\.200 1 3/ })).toBeInTheDocument();
  expect(table.getByRole('switch', { name: 'Cho phép Xem một sản phẩm' })).not.toBeChecked();

  await user.click(table.getByRole('switch', { name: 'Cho phép Tìm sản phẩm' }));
  expect(await screen.findByText('Đã lưu.')).toBeInTheDocument();
  await user.click(screen.getByRole('switch', { name: /Mở cho trợ lý AI bên ngoài/ }));
  const limit = screen.getByLabelText(/Số tin mỗi địa chỉ/);
  await user.clear(limit);
  await user.type(limit, '900');
  await user.click(screen.getByRole('button', { name: 'Lưu giới hạn' }));
  expect(screen.getByText('Nhập từ 30 đến 600.')).toBeInTheDocument();
  await user.clear(limit);
  await user.type(limit, '100');
  await user.click(screen.getByRole('button', { name: 'Lưu giới hạn' }));

  const same = { isOn: true, messageLimit: 600, closedTools: ['get_product'], expectedVersion: 4 };
  await vi.waitFor(() => {
    expect(sent()).toEqual([
      { ...same, closedTools: ['get_product', 'search_products'] },
      { ...same, isOn: false },
      { ...same, messageLimit: 100 },
    ]);
  });
});

it('says so when somebody else changed it first', async () => {
  const { user } = openPage({ 'PUT mcp': () => refusal(409, 'SETTINGS_CHANGED') });
  await user.click(await screen.findByRole('switch', { name: /Mở cho trợ lý AI bên ngoài/ }));
  expect(await screen.findByText(/Có người vừa đổi cài đặt này/)).toBeInTheDocument();
});

it('shows staff of the AI area the figures, and nothing to change', async () => {
  openPage({ 'GET me': () => ({ body: { ...signedIn('STAFF'), scopes: ['ai'] } }) });
  expect(await screen.findByRole('switch', { name: /Mở cho trợ lý AI bên ngoài/ })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Lưu giới hạn' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Về quản trị cửa hàng' })).not.toBeInTheDocument();
});
