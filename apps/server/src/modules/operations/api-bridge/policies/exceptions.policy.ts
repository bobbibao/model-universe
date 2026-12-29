import type { ConnectionArea } from '../../connections/index.js';

/**
 * What no application does, by the id of the operation. Whoever could do these would give themselves more than an admin
 * allowed, or gets nothing from it.
 */
const LEFT_OUT: ReadonlySet<string> = new Set([
  // Who may do what, and the connections themselves.
  'AdminAccount.changeRole',
  'AdminApplicationChange.approve',
  'AdminApplicationChange.get',
  'AdminApplicationChange.refuse',
  'AdminConnection.change',
  'AdminConnection.list',
  'AdminConnection.withdraw',
  'AdminConnectionRequest.allow',
  'AdminConnectionRequest.get',
  'AdminConnectionRequest.refuse',
  'AdminMcp.change',
  'AdminScope.assign',
  'AdminSecondFactor.reset',
  // A stream never ends; `AdminNotifications.listLiveAlerts` answers the same.
  'AdminNotifications.streamAlerts',
]);

/** Everything of the sign-in, and what providers and browsers send by themselves. */
const LEFT_OUT_PATHS = [/^\/api\/(?!v1\/)/, /^\/api\/v1\/(admin\/)?auth\//];

export const isLeftOut = ({ id, path }: { readonly id: string; readonly path: string }): boolean =>
  LEFT_OUT.has(id) || LEFT_OUT_PATHS.some((pattern) => pattern.test(path));

/** What the admin site uses besides its own routes and what is public. */
const ALSO_FOR_ADMINS: Readonly<Record<string, ConnectionArea>> = {
  // The photos and papers customers and partners sent.
  'Upload.read': 'shop',
};
export const areaForAdmins = (id: string): ConnectionArea | undefined => ALSO_FOR_ADMINS[id];

/** Answers with nothing but people in them, or in a form whose fields the document does not describe. */
const ONLY_PERSONAL: ReadonlySet<string> = new Set(['DirectSale.findCustomers', 'PrintCenter.list', 'Upload.read']);
export const isOnlyPersonal = (id: string): boolean => ONLY_PERSONAL.has(id);
