import { Query } from '@nestjs/cqrs';
import type { IPartnerView } from '../partner.view.js';

/** One seller: their own profile by user, `null` when they never applied; or any profile, for an admin. */
export class GetPartnerQuery extends Query<IPartnerView | null> {
  constructor(readonly where: { readonly userId: number } | { readonly partnerId: number }) {
    super();
  }
}
