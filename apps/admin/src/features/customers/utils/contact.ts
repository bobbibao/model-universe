import type { operations } from '@mu/api-client';
import type { StatusKey } from '@mu/ui';

export type ContactMessage =
  operations['AdminContactsController_list_v1']['responses'][200]['content']['application/json']['items'][number];
type ContactStatus = ContactMessage['status'];

export const CONTACT_LABELS: Readonly<Record<ContactStatus, string>> = { NEW: 'Mới', HANDLED: 'Đã xử lý' };
export const CONTACT_LOOKS: Readonly<Record<ContactStatus, StatusKey>> = { NEW: 'warning', HANDLED: 'settled' };
export const CONTACT_STATUSES = Object.keys(CONTACT_LABELS) as ContactStatus[];
