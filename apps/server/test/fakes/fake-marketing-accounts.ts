import type {
  AdPlatforms,
  IAdDay,
  IAdPlatform,
  IAdSpec,
  PlatformMode,
} from '#modules/growth/marketing/application/ads/ports/ad-platform.interface.js';
import type {
  IFacebookPage,
  IPagePost,
  IPostTotals,
} from '#modules/growth/marketing/application/posts/ports/facebook-page.interface.js';
import type { IPlatformIds } from '#modules/growth/marketing/domain/ads/ad.entity.js';
import type { AdPlatformName } from '#modules/growth/marketing/domain/shared/capability.js';

type Call = readonly [method: string, id: string, detail?: unknown];

/** Remembers what it was asked. `before` runs ahead of every call: throw in it to refuse, or change something else. */
abstract class FakeAccount {
  mode: PlatformMode = 'fake';
  calls: Call[] = [];
  before: ((method: string) => Promise<void> | void) | undefined;

  protected async record(...call: Call): Promise<void> {
    await this.before?.(call[0]);
    this.calls.push(call);
  }

  reset(): void {
    this.mode = 'fake';
    this.calls = [];
    this.before = undefined;
  }
}

export class FakeAdPlatform extends FakeAccount implements IAdPlatform {
  days: IAdDay[] = [];
  specs: IAdSpec[] = [];

  constructor(private readonly platform: AdPlatformName) {
    super();
  }

  async createPaused(ad: IAdSpec): Promise<IPlatformIds> {
    await this.record('create', ad.ref);
    this.specs.push(ad);
    return { externalId: `${this.platform}:${ad.ref}`, platformData: { group: `group-of-${ad.ref}` } };
  }

  activate({ externalId }: IPlatformIds): Promise<void> {
    return this.record('activate', externalId);
  }

  pause({ externalId }: IPlatformIds): Promise<void> {
    return this.record('pause', externalId);
  }

  setDailyBudget({ externalId }: IPlatformIds, dailyBudgetVnd: number): Promise<void> {
    return this.record('budget', externalId, dailyBudgetVnd);
  }

  /** As Meta does it. */
  async setObjective({ externalId }: IPlatformIds, ad: IAdSpec): Promise<IPlatformIds> {
    await this.record('objective', externalId, ad.objective);
    return { externalId: `${this.platform}:${ad.ref}:${ad.objective}`, platformData: {} };
  }

  async listDays(): Promise<IAdDay[]> {
    await this.record('days', '');
    return this.days;
  }

  override reset(): void {
    super.reset();
    this.days = [];
    this.specs = [];
  }
}

export class FakeFacebookPage extends FakeAccount implements IFacebookPage {
  posts: IPagePost[] = [];
  totals: IPostTotals = { impressions: 0, reach: 0, engagements: 0, clicks: 0 };

  async publish(post: IPagePost): Promise<string> {
    await this.record('publish', '');
    this.posts.push(post);
    return `post-${this.posts.length}`;
  }

  remove(externalId: string): Promise<void> {
    return this.record('remove', externalId);
  }

  async readTotals(externalId: string): Promise<IPostTotals> {
    await this.record('totals', externalId);
    return this.totals;
  }

  override reset(): void {
    super.reset();
    this.posts = [];
  }
}

export const fakeAdPlatforms = (): AdPlatforms & Record<AdPlatformName, FakeAdPlatform> => ({
  meta: new FakeAdPlatform('meta'),
  google: new FakeAdPlatform('google'),
  tiktok: new FakeAdPlatform('tiktok'),
});
