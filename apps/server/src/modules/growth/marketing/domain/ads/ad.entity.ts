import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { AdObjective, IAdTexts } from './ad-content.js';
import { DAY_MS, daysLeft } from './budget.policy.js';
import type { AdPlatformName } from '../shared/capability.js';

/** `creating` until the platform answered; it never delivers then. */
export type AdStatus = 'creating' | 'paused' | 'active' | 'ended' | 'reverted';

export interface IAdCreative extends IAdTexts {
  /** The address of the picture, or of the video on TikTok. */
  readonly mediaUrl: string | null;
}

/** The ad as the platform knows it. */
export interface IPlatformIds {
  readonly externalId: string;
  /** The ids below the campaign. */
  readonly platformData: Readonly<Record<string, string>>;
}

export interface IAdProps {
  readonly ref: string;
  readonly campaignRef: string | null;
  readonly platform: AdPlatformName;
  readonly status: AdStatus;
  readonly objective: AdObjective;
  readonly dailyBudgetVnd: number;
  /** Never less than what it spent. */
  readonly totalBudgetVnd: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  /** Set once, when it delivered for the first time. */
  readonly activatedAt: Date | null;
  /** Where in the shop it leads. */
  readonly linkPath: string;
  readonly creative: IAdCreative;
  readonly ids: IPlatformIds | null;
  /** We stopped it, and the platform did not confirm that yet. */
  readonly isStopPending: boolean;
  readonly agentActionId: number | null;
}

export type INewAd = Pick<
  IAdProps,
  'ref' | 'campaignRef' | 'platform' | 'objective' | 'dailyBudgetVnd' | 'linkPath' | 'creative' | 'agentActionId'
> & { readonly startsAt: Date; readonly days: number };

/** A paid ad. Its status is decided here first; the platform follows. */
export class Ad {
  private constructor(private current: IAdProps) {}

  static create({ days, ...ad }: INewAd): Ad {
    return new Ad({
      ...ad,
      status: 'creating',
      totalBudgetVnd: ad.dailyBudgetVnd * days,
      endsAt: new Date(ad.startsAt.getTime() + days * DAY_MS),
      activatedAt: null,
      ids: null,
      isStopPending: false,
    });
  }

  static restore(props: IAdProps): Ad {
    return new Ad(props);
  }

  get props(): IAdProps {
    return this.current;
  }

  get isClosed(): boolean {
    return this.current.status === 'ended' || this.current.status === 'reverted';
  }

  /** The platform created it, paused. */
  attach(ids: IPlatformIds): void {
    this.change({ ids, status: this.current.status === 'creating' ? 'paused' : this.current.status });
  }

  /** `false` when it delivers already. */
  activate(now: Date): boolean {
    const { status, endsAt, ids, activatedAt } = this.current;
    if (status === 'active') return false;
    if (this.isClosed || endsAt <= now) throw new ConflictError('The ad has ended.', { reason: 'AD_CLOSED' });
    if (!ids) throw new ConflictError('The platform has not created the ad yet.', { reason: 'AD_NOT_READY' });
    this.change({ status: 'active', activatedAt: activatedAt ?? now, isStopPending: false });
    return true;
  }

  /** The platform did not start it, or did not say so: then it is stopped to be sure. */
  undoActivation(): void {
    if (this.current.status === 'active') this.change({ status: 'paused', isStopPending: true });
  }

  /** `false` when it was not delivering. */
  pause(): boolean {
    if (this.current.status !== 'active') return false;
    this.change({ status: 'paused', isStopPending: true });
    return true;
  }

  /** For good; what it holds of the budget is given back. `false` when it was closed already. */
  close(status: 'ended' | 'reverted'): boolean {
    if (this.current.status === status || this.current.status === 'reverted') return false;
    this.change({ status, isStopPending: this.current.isStopPending || this.current.status === 'active' });
    return true;
  }

  confirmStop(): void {
    if (this.current.status !== 'active') this.change({ isStopPending: false });
  }

  /** What the change costs until the ad ends; negative when it gives money back. */
  budgetDifferenceVnd(dailyBudgetVnd: number, now: Date): number {
    return (dailyBudgetVnd - this.current.dailyBudgetVnd) * daysLeft(now, this.current.endsAt);
  }

  setBudget(dailyBudgetVnd: number, totalBudgetVnd: number, spentVnd: number): void {
    this.change({ dailyBudgetVnd, totalBudgetVnd: Math.max(spentVnd, totalBudgetVnd) });
  }

  /** `ids`: of the campaign that replaces it on a platform where the objective of one is fixed. */
  setObjective(objective: AdObjective, ids: IPlatformIds | null): void {
    this.change({ objective, ...(ids && { ids }) });
  }

  private change(changes: Partial<IAdProps>): void {
    this.current = { ...this.current, ...changes };
  }
}

/** For steps that need the platform to know the ad. */
export const requireIds = ({ props: { ids } }: Ad): IPlatformIds => {
  if (!ids) throw new InvalidRequestError('The platform does not know this ad.', { reason: 'AD_NOT_READY' });
  return ids;
};
