import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Supplier } from '../src/features/suppliers/utils/supplier';
import { isWrite, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

const AT = '2026-12-20T03:00:00.000Z';

const supplierOf = (values: Partial<Supplier> = {}): Supplier => ({
  id: 2,
  name: 'Bandai Distributors',
  contactName: 'Hùng',
  contactPhone: '0901234567',
  contactEmail: 'hung@bandai.example',
  website: 'https://bandai.example',
  logo: null,
  isActive: true,
  createdAt: AT,
  ...values,
});

const openSuppliers = (
  path = '/suppliers',
  answers: Parameters<typeof stubAdminApi>[0] = {},
  role: 'ADMIN' | 'STAFF' = 'ADMIN',
) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn(role) }),
    'GET suppliers': () => ({ body: { items: [supplierOf()], page: 1, perPage: 10, total: 1 } }),
    ...answers,
  });
  return { calls, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the suppliers page', () => {
  it('lists suppliers, filters by status, and sends query parameters', async () => {
    const { calls, user } = openSuppliers('/suppliers?q=bandai&status=active');
    expect(await screen.findByText('Bandai Distributors')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Truy cập' })).toHaveAttribute('href', 'https://bandai.example');
    expect(calls.find(({ call }) => call === 'GET suppliers')?.search).toContain('q=bandai');
    expect(calls.find(({ call }) => call === 'GET suppliers')?.search).toContain('status=active');

    await user.click(screen.getByRole('combobox', { name: 'Trạng thái' }));
    await user.click(await screen.findByRole('option', { name: 'Ngừng hợp tác' }));
    await waitFor(() => {
      expect(calls.findLast(({ call }) => call === 'GET suppliers')?.search).toContain('status=inactive');
    });
  });

  it('adds a supplier with validation, shows a refusal, and keeps the Idempotency-Key on retry', async () => {
    let attempts = 0;
    const { calls, user } = openSuppliers('/suppliers', {
      'GET suppliers': () => ({ body: { items: [], page: 1, perPage: 10, total: 0 } }),
      'POST suppliers': () => {
        attempts += 1;
        if (attempts === 1) return refusal(503, 'TOO_MANY_REQUESTS');
        return { status: 201, body: supplierOf({ id: 9, name: 'Motor Nuclear VN' }) };
      },
    });

    await user.click(await screen.findByRole('button', { name: 'Thêm nhà cung cấp' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu nhà cung cấp' }));
    expect(await within(dialog).findByText('Vui lòng nhập tên nhà cung cấp.')).toBeInTheDocument();
    expect(calls.filter(({ call }) => call === 'POST suppliers')).toHaveLength(0);

    await user.type(within(dialog).getByLabelText(/Tên nhà cung cấp/), 'Motor Nuclear VN');
    await user.type(within(dialog).getByLabelText('Người liên hệ'), 'Minh');
    await user.type(within(dialog).getByLabelText('Số điện thoại'), '0909888777');
    await user.type(within(dialog).getByLabelText('Email'), 'Minh@Supplier.Example');
    await user.type(within(dialog).getByLabelText('Website'), 'https://mn.example');

    await user.click(within(dialog).getByRole('button', { name: 'Lưu nhà cung cấp' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Có quá nhiều yêu cầu cùng lúc.');

    await user.click(within(dialog).getByRole('button', { name: 'Lưu nhà cung cấp' }));
    expect(await screen.findByText('Đã lưu nhà cung cấp Motor Nuclear VN.')).toBeInTheDocument();

    const posts = calls.filter(({ call }) => call === 'POST suppliers');
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toEqual({
      name: 'Motor Nuclear VN',
      contactName: 'Minh',
      contactPhone: '0909888777',
      contactEmail: 'minh@supplier.example',
      website: 'https://mn.example',
      logo: null,
      isActive: true,
    });
    expect(posts[0]?.requestKey).toBeTruthy();
    expect(posts[1]?.requestKey).toBe(posts[0]?.requestKey);
  });

  it('updates an existing supplier including its active toggle', async () => {
    const { calls, user } = openSuppliers('/suppliers', {
      'PUT suppliers/2': () => ({ body: supplierOf({ isActive: false }) }),
    });

    await user.click(await screen.findByRole('button', { name: 'Sửa Bandai Distributors' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Lưu nhà cung cấp' }));

    expect(await screen.findByText('Đã lưu nhà cung cấp Bandai Distributors.')).toBeInTheDocument();
    expect(calls.find(({ call }) => call === 'PUT suppliers/2')?.body).toMatchObject({
      name: 'Bandai Distributors',
      isActive: false,
    });
  });

  it('shows why a supplier in use cannot be deleted', async () => {
    const { calls, user } = openSuppliers('/suppliers', {
      'DELETE suppliers/2': () => refusal(409, 'SUPPLIER_IN_USE'),
    });

    await user.click(await screen.findByRole('button', { name: 'Xóa Bandai Distributors' }));
    await user.click(await screen.findByRole('button', { name: 'Xóa nhà cung cấp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/vẫn còn sản phẩm hoặc phiếu nhập kho/);
    expect(calls.filter(({ call }) => call === 'DELETE suppliers/2')).toHaveLength(1);
  });

  it('redirects staff away from suppliers without allowing writes', async () => {
    const { address, calls } = openSuppliers(
      '/suppliers',
      { 'GET orders': () => ({ body: { items: [], page: 1, perPage: 20, total: 0 } }) },
      'STAFF',
    );
    await waitFor(() => {
      expect(address()).toBe('/orders');
    });
    expect(calls.filter(({ call }) => isWrite(call))).toHaveLength(0);
  });
});
