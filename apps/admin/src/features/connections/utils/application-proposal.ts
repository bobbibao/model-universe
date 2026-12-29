import type { operations } from '@mu/api-client';
import { formatVnd } from '@mu/ui';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { ADJUSTMENT_REASON_LABELS } from '../../products/utils/stock-adjustment';

export type ProposalPage =
  operations['ApplicationProposalController_list_v1']['responses'][200]['content']['application/json'];
export type ApplicationProposal = ProposalPage['items'][number];

export const PROPOSALS_PATH = '/ai/connections/proposals';

export const loadProposals = async (query: {
  readonly state?: ApplicationProposal['state'];
  readonly page: number;
  readonly perPage: number;
}): Promise<ProposalPage> => bodyOf(await shopApi.GET('/api/v1/admin/application-proposals', { params: { query } }));

/** 0 for whoever may not decide them. */
export const countOpenProposals = async (): Promise<number> => {
  const { total } = await loadProposals({ state: 'open', page: 1, perPage: 1 }).catch(() => ({ total: 0 }));
  return total;
};

const priceText = (vnd: number | null): string => (vnd === null ? 'chưa có' : formatVnd(vnd));

/** Before and after, one line for each number that changes. */
export const changeLines = ({ change }: Pick<ApplicationProposal, 'change'>): readonly string[] => {
  if (change.kind === 'stock')
    return [`Tồn kho: ${change.before.stock} → ${change.after.stock}`, ADJUSTMENT_REASON_LABELS[change.stockReason]];
  const { before, after } = change;
  return [
    `Giá bán S: ${priceText(before.sellingPriceVnd)} → ${priceText(after.sellingPriceVnd)}`,
    `Giá trên web: ${priceText(before.listPriceVnd)} → ${priceText(after.listPriceVnd)}`,
    `Giá thu mua: ${priceText(before.buybackPriceVnd)} → ${priceText(after.buybackPriceVnd)}`,
  ];
};
