import { describe, expect, it } from 'vitest';
import { Ad } from '#modules/growth/marketing/domain/ads/ad.entity.js';
import { daysLeft, remainingVnd } from '#modules/growth/marketing/domain/ads/budget.policy.js';
import { campaignKind } from '#modules/growth/marketing/domain/shared/capability.js';
import { assertPublishable } from '#modules/growth/marketing/domain/drafts/draft-publication.policy.js';
import { isToBeAskedAgain } from '#modules/growth/marketing/domain/campaigns/outcome.js';
import { adLink, postLink, publicAddress } from '#modules/growth/marketing/domain/campaigns/tracked-link.js';
import { SimulatedAdPlatform } from '#modules/growth/marketing/infrastructure/simulated/simulated-ad.platform.js';
import { SimulatedFacebookPage } from '#modules/growth/marketing/infrastructure/simulated/simulated-facebook.page.js';
import { type SaveDraftDto, saveDraftSchema } from '#modules/growth/marketing/presentation/dto/marketing-draft.dto.js';

const NOW = new Date('2026-10-01T03:00:00Z');
const inDays = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
const IDS = { externalId: 'c1', platformData: {} };
const newAd = () =>
  Ad.create({
    ref: 'ad-1',
    campaignRef: 'campaign-1',
    platform: 'meta',
    objective: 'traffic',
    dailyBudgetVnd: 200_000,
    days: 5,
    startsAt: NOW,
    linkPath: '/',
    creative: {
      headline: 'H',
      primaryText: 'P',
      headlines: [],
      descriptions: [],
      keywords: [],
      adText: null,
      mediaUrl: null,
    },
    agentActionId: null,
  });

describe('an ad', () => {
  it('costs its daily budget for every day', () => {
    expect(newAd().props).toMatchObject({ status: 'creating', totalBudgetVnd: 1_000_000, endsAt: inDays(5) });
  });

  it('starts only when the platform knows it, and not after its end', () => {
    const ad = newAd();
    expect(() => ad.activate(NOW)).toThrow('has not created');
    ad.attach(IDS);
    expect(() => ad.activate(inDays(5))).toThrow('ended');
    expect(ad.activate(NOW)).toBe(true);
    expect(ad.activate(NOW)).toBe(false);
    expect(ad.pause()).toBe(true);
    expect(ad.pause()).toBe(false);
    ad.activate(inDays(1));
    expect(ad.props.activatedAt).toEqual(NOW);
  });

  it('remembers that its platform has to confirm a stop, unless it runs again', () => {
    const ad = newAd();
    ad.attach(IDS);
    ad.activate(NOW);
    ad.pause();
    expect(ad.props.isStopPending).toBe(true);
    ad.activate(NOW);
    ad.confirmStop();
    expect(ad.props).toMatchObject({ status: 'active', isStopPending: false });
    ad.close('ended');
    expect(ad.props).toMatchObject({ status: 'ended', isStopPending: true });
    ad.confirmStop();
    expect(ad.props.isStopPending).toBe(false);
  });

  it('stays closed when its platform answers afterwards', () => {
    const ad = newAd();
    ad.close('ended');
    ad.attach(IDS);
    expect(ad.props).toMatchObject({ status: 'ended', ids: IDS });
    expect(ad.close('reverted')).toBe(true);
    expect(ad.close('ended')).toBe(false);
  });

  it('never has a budget below what it spent', () => {
    const ad = newAd();
    expect(ad.budgetDifferenceVnd(100_000, inDays(2.5))).toBe(-300_000);
    ad.setBudget(100_000, 700_000, 750_000);
    expect(ad.props).toMatchObject({ dailyBudgetVnd: 100_000, totalBudgetVnd: 750_000 });
  });
});

describe('the budget of a month', () => {
  it('counts from the spend when that is more than what was reserved', () => {
    expect(remainingVnd({ capVnd: 1_000, reservedVnd: 600, spentVnd: 200 })).toBe(400);
    expect(remainingVnd({ capVnd: 1_000, reservedVnd: 600, spentVnd: 1_100 })).toBe(-100);
  });

  it('counts a started day, and one at least', () => {
    expect(daysLeft(NOW, inDays(2.1))).toBe(3);
    expect(daysLeft(NOW, inDays(-1))).toBe(1);
  });
});

describe('a draft', () => {
  const draft = (changes: object): SaveDraftDto =>
    saveDraftSchema.parse({ name: 'Sale', channel: 'facebook', ...changes });
  const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();
  const META = { channel: 'meta', headline: 'H', primaryText: 'P', mediaKeys: ['asset:1'] };

  it.each([
    { message: 'Hello' },
    { message: 'Hello', scheduledAt: at(10) },
    { message: 'Hello', mediaKeys: ['asset:1', 'product:A-1'] },
    { ...META, startsAt: at(1) },
    { channel: 'tiktok', adText: 'T', mediaKeys: ['asset:2'] },
    { channel: 'google', headlines: ['a', 'b', 'c'], descriptions: ['d', 'e'], keywords: ['k'] },
  ])('can be sent: %j', (changes) => {
    expect(() => {
      assertPublishable(draft(changes), NOW);
    }).not.toThrow();
  });

  it.each([
    [{}, 'needs a text'],
    [{ message: 'Hello', scheduledAt: at(9) }, 'at least 10 minutes'],
    [{ message: 'Hello', scheduledAt: at(31 * 24 * 60) }, 'at most 30 days'],
    [{ ...META, startsAt: at(-1) }, 'for later'],
    [{ ...META, mediaKeys: [] }, 'a picture'],
    [{ ...META, mediaKeys: ['asset:1', 'asset:2'] }, 'one picture'],
    [{ ...META, headline: '' }, 'a headline'],
    [{ ...META, dailyBudgetVnd: 9_999 }, 'at least 10000'],
    [{ ...META, dailyBudgetVnd: 500_000_000, durationDays: 3 }, 'at most 1000000000'],
    [{ channel: 'tiktok', adText: 'T', mediaKeys: ['product:A-1'] }, 'a video'],
    [{ channel: 'google', headlines: ['a', 'b', ' '], descriptions: ['d', 'e'], keywords: ['k'] }, '3 to 15 headlines'],
  ])('is not ready: %j', (changes, message) => {
    expect(() => {
      assertPublishable(draft(changes), NOW);
    }).toThrow(message);
  });

  it.each([
    { name: ' ' },
    { linkPath: '//elsewhere.example' },
    { linkPath: 'https://elsewhere.example' },
    { mediaKeys: ['https://elsewhere.example/x.png'] },
    { mediaKeys: ['asset:1', 'asset:1'] },
    { durationDays: 31 },
    { mesage: 'Hello' },
  ])('is refused: %j', (changes) => {
    expect(saveDraftSchema.safeParse({ name: 'Sale', channel: 'facebook', ...changes }).success).toBe(false);
  });
});

it('builds links that say which campaign brought a customer', () => {
  expect(postLink('https://shop.example', '/shop?brand=1', 'ag-1')).toBe(
    'https://shop.example/shop?brand=1&utm_source=facebook&utm_medium=social&utm_campaign=ag-1',
  );
  expect(adLink('https://shop.example', { platform: 'meta', path: '/', campaign: 'c', ref: 'a' })).toBe(
    'https://shop.example/?utm_source=facebook&utm_medium=cpc&utm_campaign=c&utm_content=a',
  );
  expect(publicAddress('https://shop.example', '/uploads/x.webp')).toBe('https://shop.example/uploads/x.webp');
  expect(publicAddress('https://shop.example', 'https://media.example/x.webp')).toBe('https://media.example/x.webp');
});

it('names what a campaign mostly is', () => {
  expect(campaignKind(['ads_meta', 'ads_google'])).toBe('ads');
  expect(campaignKind(['facebook_post'])).toBe('content');
  expect(campaignKind(['promotion', 'ads_meta'])).toBe('mixed');
});

it('asks again after two negative results in a row', () => {
  expect(isToBeAskedAgain(['negative', 'negative'])).toBe(true);
  expect(isToBeAskedAgain(['negative', 'inconclusive'])).toBe(false);
  expect(isToBeAskedAgain(['negative'])).toBe(false);
});

describe('the simulation', () => {
  it('spends 70 to 100% of the budget on every day, never more than the total', async () => {
    const delivery = {
      ref: 'ad-1',
      ids: IDS,
      since: '2026-10-01',
      until: '2026-10-31',
      dailyBudgetVnd: 200_000,
      totalBudgetVnd: 500_000,
      activatedAt: NOW,
      endsAt: inDays(5),
    };
    const days = await new SimulatedAdPlatform('meta').listDays(delivery);
    expect(days.map(({ date }) => date)).toEqual(['01', '02', '03', '04', '05', '06'].map((day) => `2026-10-${day}`));
    expect(days[0]!.spendVnd).toBeGreaterThanOrEqual(140_000);
    expect(days[0]!.spendVnd).toBeLessThanOrEqual(200_000);
    expect(days.reduce((total, { spendVnd }) => total + spendVnd, 0)).toBe(500_000);
    expect(await new SimulatedAdPlatform('meta').listDays({ ...delivery, since: '2026-10-05' })).toEqual(days.slice(4));
  });

  it('shows a post less often every day', async () => {
    const page = new SimulatedFacebookPage();
    const first = await page.readTotals('post', NOW, NOW);
    const second = await page.readTotals('post', NOW, inDays(1));
    expect(second.impressions - first.impressions).toBeLessThan(first.impressions);
    expect(second.impressions).toBeGreaterThan(first.impressions);
  });
});
