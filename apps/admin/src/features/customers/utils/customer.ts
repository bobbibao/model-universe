import type { operations } from '@mu/api-client';

export type Customer = operations['AdminCustomersController_read_v1']['responses'][200]['content']['application/json'];
export type AccountRow =
  operations['AdminAccountController_list_v1']['responses'][200]['content']['application/json']['items'][number];
type Role = AccountRow['role'];

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  USER: 'Khách hàng',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
};
export const ROLES = Object.keys(ROLE_LABELS) as Role[];

export const ADMIN_SCOPE_LABELS = {
  finance: 'Tài chính',
  compliance: 'Pháp chế',
} as const;

export const customerPath = (id: number): string => `/customers/${id}`;

type Named = Pick<AccountRow, 'firstName' | 'lastName' | 'email'>;
export const customerName = ({ firstName, lastName, email }: Named): string =>
  `${lastName} ${firstName}`.trim() || email;
