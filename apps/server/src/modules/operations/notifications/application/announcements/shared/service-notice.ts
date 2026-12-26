import { type INoticeEmail, renderNotice } from './notice-email.js';
import type { ICustomerNotice } from '../../notices/services/notices.service.js';

interface IServiceNotice extends Omit<ICustomerNotice, 'email'>, Omit<INoticeEmail, 'action' | 'details'> {
  readonly rows?: INoticeEmail['details'];
  /** The page of the shop, such as `/vi/reservations`. */
  readonly path: string;
  readonly linkText: string;
}

/** A notice of a service of the shop, with an email that has the same title. */
export const serviceNotice = (notice: IServiceNotice, shopUrl: string): ICustomerNotice => {
  const { customerUserId, kind, entityId, dedupeKey, details, rows, path, linkText, ...email } = notice;
  const action = { text: linkText, url: `${shopUrl}${path}` };
  const html = renderNotice({ ...email, details: rows ?? [], action }, shopUrl);
  return { customerUserId, kind, entityId, dedupeKey, details, email: { subject: email.title, html } };
};
