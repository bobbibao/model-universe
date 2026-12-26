import type { operations } from '@mu/api-client';
import type { LoaderFunctionArgs } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { ApiProblem } from '../../../lib/api/api-problem';
import { shopApi } from '../../../lib/api/shop-api';
import { instantOf, shopClock } from '../../../lib/dates/shop-clock';
import { type MarketingStatus, pageQueryOf } from './marketing';
import { postedPhotoUrl } from './photo-text';

type DraftPage = operations['AdminMarketingDraftsController_list_v1']['responses'][200]['content']['application/json'];
export type Draft = DraftPage['items'][number];
export type DraftRequest =
  operations['AdminMarketingDraftsController_create_v1']['requestBody']['content']['application/json'];
export type MarketingOptions =
  operations['AdminMarketingController_options_v1']['responses'][200]['content']['application/json'];
export type MarketedProduct = MarketingOptions['products'][number];
export type Asset = MarketingOptions['assets'][number];
type Content = Draft['content'];
export type Channel = Content['channel'];

/** The fields as they are typed. */
export interface IDraftForm extends Omit<
  Content,
  'scheduledAt' | 'startsAt' | 'dailyBudgetVnd' | 'durationDays' | 'headlines' | 'descriptions' | 'keywords'
> {
  /** When a post goes out or an ad starts, on the clock of the shop; empty for at once. */
  readonly plannedAt: string;
  readonly dailyBudgetVnd: number | null;
  readonly durationDays: string;
  /** One on each line. */
  readonly headlines: string;
  readonly descriptions: string;
  readonly keywords: string;
}

export const DRAFTS_PATH = '/marketing';
export const draftPath = (id: number): string => `${DRAFTS_PATH}/${id}`;

export const CHANNELS: Readonly<Record<Channel, string>> = {
  facebook: 'Bài đăng Facebook',
  meta: 'Quảng cáo Facebook, Instagram',
  google: 'Quảng cáo Google Search',
  tiktok: 'Quảng cáo TikTok',
};

/** The limits of the platforms; the server checks them again. */
export const LIMITS = {
  name: 255,
  linkPath: 500,
  message: 5_000,
  headline: 40,
  primaryText: 2_000,
  adText: 100,
  brief: 3_000,
  audience: 1_000,
  headlines: { items: 15, length: 30 },
  descriptions: { items: 4, length: 90 },
  keywords: { items: 50, length: 80 },
} as const;
const MIN_DAILY_BUDGET_VND = 10_000;
const MAX_BUDGET_VND = 1_000_000_000;
const MAX_AD_DAYS = 30;
const MINUTE_MS = 60_000;
const MIN_POST_DELAY_MS = 10 * MINUTE_MS;
const MAX_DELAY_MS = 30 * 24 * 60 * MINUTE_MS;

const SHOP_LINK = '/cua-hang';

export const EMPTY_FORM: IDraftForm = {
  name: '',
  channel: 'facebook',
  objective: 'traffic',
  brief: '',
  audience: '',
  tone: 'Tự nhiên, rõ ràng',
  linkPath: SHOP_LINK,
  skus: [],
  mediaKeys: [],
  plannedAt: '',
  dailyBudgetVnd: 100_000,
  durationDays: '7',
  message: '',
  headline: '',
  primaryText: '',
  headlines: '',
  descriptions: '',
  keywords: '',
  adText: '',
};

export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const isPost = ({ channel }: Pick<IDraftForm, 'channel'>): boolean => channel === 'facebook';

const formOf = ({ content }: Draft): IDraftForm => {
  const { scheduledAt, startsAt, durationDays, headlines, descriptions, keywords, ...rest } = content;
  const plannedAt = isPost(content) ? scheduledAt : startsAt;
  return {
    ...rest,
    plannedAt: plannedAt ? shopClock(plannedAt) : '',
    durationDays: String(durationDays),
    headlines: headlines.join('\n'),
    descriptions: descriptions.join('\n'),
    keywords: keywords.join('\n'),
  };
};

/** A new draft with the content of one that was sent. */
const copyOf = (draft: Draft): IDraftForm => ({
  ...formOf(draft),
  name: `${draft.content.name} (bản sao)`.slice(0, LIMITS.name),
  plannedAt: '',
});

export const requestOf = (form: IDraftForm): DraftRequest => {
  const { plannedAt, dailyBudgetVnd, durationDays, headlines, descriptions, keywords, ...rest } = form;
  const instant = plannedAt ? instantOf(plannedAt) : null;
  return {
    ...rest,
    scheduledAt: isPost(form) ? instant : null,
    startsAt: isPost(form) ? null : instant,
    dailyBudgetVnd: dailyBudgetVnd ?? 0,
    durationDays: Number(durationDays),
    headlines: linesOf(headlines),
    descriptions: linesOf(descriptions),
    keywords: linesOf(keywords),
  };
};

export const totalVndOf = ({ dailyBudgetVnd, durationDays }: IDraftForm): number =>
  (dailyBudgetVnd ?? 0) * (Number(durationDays) || 0);

const linesError = (
  text: string,
  { items, length }: { readonly items: number; readonly length: number },
): string | undefined => {
  const lines = linesOf(text);
  if (lines.length > items) return `Tối đa ${items} dòng.`;
  const tooLong = lines.findIndex((line) => line.length > length);
  return tooLong < 0 ? undefined : `Dòng ${tooLong + 1} dài quá ${length} ký tự.`;
};

export type DraftErrors = Partial<Record<keyof IDraftForm, string>>;

/** What keeps the server from writing it down. */
export const errorsOf = (form: IDraftForm): DraftErrors => {
  const days = Number(form.durationDays);
  const found: Partial<Record<keyof IDraftForm, string | undefined>> = {
    name: form.name.trim() ? undefined : 'Vui lòng nhập tên chiến dịch.',
    linkPath: /^\/(?!\/)[^\s\\]*$/.test(form.linkPath.trim())
      ? undefined
      : 'Hãy nhập đường dẫn trong shop, bắt đầu bằng dấu /.',
    durationDays:
      Number.isInteger(days) && days >= 1 && days <= MAX_AD_DAYS ? undefined : `Từ 1 đến ${MAX_AD_DAYS} ngày.`,
    dailyBudgetVnd: (form.dailyBudgetVnd ?? 0) <= MAX_BUDGET_VND ? undefined : 'Ngân sách vượt mức hệ thống cho phép.',
    headlines: linesError(form.headlines, LIMITS.headlines),
    descriptions: linesError(form.descriptions, LIMITS.descriptions),
    keywords: linesError(form.keywords, LIMITS.keywords),
  };
  return Object.fromEntries(Object.entries(found).filter(([, problem]) => problem !== undefined));
};

const missingText = (form: IDraftForm): readonly string[] => {
  const hasMedia = form.mediaKeys.length > 0;
  switch (form.channel) {
    case 'facebook':
      return form.message.trim() ? [] : ['Viết nội dung bài đăng.'];
    case 'meta':
      return [
        ...(form.headline.trim() && form.primaryText.trim() ? [] : ['Viết tiêu đề và nội dung quảng cáo.']),
        ...(hasMedia ? [] : ['Chọn một ảnh.']),
      ];
    case 'google':
      return [
        ...(linesOf(form.headlines).length >= 3 ? [] : ['Viết ít nhất 3 tiêu đề.']),
        ...(linesOf(form.descriptions).length >= 2 ? [] : ['Viết ít nhất 2 mô tả.']),
        ...(linesOf(form.keywords).length > 0 ? [] : ['Thêm ít nhất một từ khóa.']),
      ];
    case 'tiktok':
      return [...(form.adText.trim() ? [] : ['Viết nội dung quảng cáo.']), ...(hasMedia ? [] : ['Chọn một video.'])];
  }
};

/** What it still lacks before it can be sent. */
export const missingOf = (form: IDraftForm, nowMs: number): readonly string[] => {
  const missing = [...missingText(form)];
  if (form.plannedAt) {
    const delayMs = Date.parse(instantOf(form.plannedAt)) - nowMs;
    if (delayMs < (isPost(form) ? MIN_POST_DELAY_MS : 0) || delayMs > MAX_DELAY_MS)
      missing.push(
        isPost(form)
          ? 'Hẹn giờ cách hiện tại ít nhất 10 phút và trong 30 ngày tới.'
          : 'Chọn giờ bắt đầu trong 30 ngày tới.',
      );
  }
  if (!isPost(form)) {
    if ((form.dailyBudgetVnd ?? 0) < MIN_DAILY_BUDGET_VND) missing.push('Đặt ngân sách ít nhất 10.000 ₫ mỗi ngày.');
    if (totalVndOf(form) > MAX_BUDGET_VND) missing.push('Giảm tổng ngân sách xuống mức hệ thống cho phép.');
  }
  return missing;
};

export interface IMediaChoice {
  readonly key: string;
  readonly url: string;
  /** The photo of a product with its price or note, as it goes out. */
  readonly postedUrl?: string;
  readonly title: string;
  readonly kind: 'image' | 'video';
}

/** The photos of the chosen products and what was uploaded, of the kind this channel takes. */
export const mediaChoicesOf = ({ products, assets }: MarketingOptions, form: IDraftForm): readonly IMediaChoice[] => {
  if (form.channel === 'google') return [];
  const uploaded = assets.map(({ id, kind, title, url }) => ({ key: `asset:${id}`, kind, title, url }));
  if (form.channel === 'tiktok') return uploaded.filter(({ kind }) => kind === 'video');
  const photos = products
    .filter(({ sku }) => form.skus.includes(sku))
    .flatMap(({ id: productId, sku, name, imageUrl, images }) =>
      [
        ...(imageUrl ? [{ key: `product:${sku}`, url: imageUrl }] : []),
        ...images.filter(({ url }) => url !== imageUrl).map(({ id, url }) => ({ key: `image:${id}`, url })),
      ].map((photo) => ({
        ...photo,
        postedUrl: postedPhotoUrl(productId, photo.url),
        kind: 'image' as const,
        title: name,
      })),
    );
  return [...photos, ...uploaded.filter(({ kind }) => kind === 'image')];
};

/** Keeps the pictures that still fit; an ad takes one, a post as many as wanted. */
const fitting = (options: MarketingOptions, form: IDraftForm): IDraftForm => {
  const choices = new Set(mediaChoicesOf(options, form).map(({ key }) => key));
  const kept = form.mediaKeys.filter((key) => choices.has(key));
  return { ...form, mediaKeys: isPost(form) ? kept : kept.slice(0, 1) };
};

export const withChannel = (options: MarketingOptions, form: IDraftForm, channel: Channel): IDraftForm =>
  fitting(options, { ...form, channel });

const linkOf = (options: MarketingOptions, skus: readonly string[]): string => {
  const [first, ...others] = skus;
  const product = others.length === 0 ? options.products.find(({ sku }) => sku === first) : undefined;
  return product ? `/san-pham/${product.id}` : SHOP_LINK;
};

/** New products bring their first photo, and the link follows them until somebody writes another one. */
export const withProducts = (options: MarketingOptions, form: IDraftForm, skus: readonly string[]): IDraftForm => {
  const added = skus.filter((sku) => !form.skus.includes(sku)).map((sku) => `product:${sku}`);
  return fitting(options, {
    ...form,
    skus: [...skus],
    mediaKeys: [...form.mediaKeys, ...added],
    linkPath: form.linkPath === linkOf(options, form.skus) ? linkOf(options, skus) : form.linkPath,
  });
};

/** What became of it matters more than that it was sent. */
export const statusOf = ({ status, campaignStatus, adStatus, postStatus }: Draft): MarketingStatus =>
  campaignStatus === 'ended' ? 'ended' : (adStatus ?? postStatus ?? campaignStatus ?? status);

export const loadDrafts = async ({ request }: LoaderFunctionArgs): Promise<DraftPage> =>
  bodyOf(await shopApi.GET('/api/v1/admin/marketing/drafts', { params: { query: pageQueryOf(request) } }));

const loadDraft = async (id: string): Promise<Draft> => {
  if (!/^[1-9]\d{0,8}$/.test(id)) throw new ApiProblem(new Response(null, { status: 404 }), undefined);
  return bodyOf(
    await shopApi.GET('/api/v1/admin/marketing/drafts/{draftId}', { params: { path: { draftId: Number(id) } } }),
  );
};

/** `/marketing/new?from=7` starts with a copy. */
export const loadDraftPage = async ({ params, request }: LoaderFunctionArgs) => {
  const source = new URL(request.url).searchParams.get('from');
  const [options, draft, copied] = await Promise.all([
    shopApi.GET('/api/v1/admin/marketing/options'),
    params.draftId === undefined ? null : loadDraft(params.draftId),
    source === null ? null : loadDraft(source),
  ]);
  const start = draft ? formOf(draft) : copied ? copyOf(copied) : EMPTY_FORM;
  return { options: bodyOf(options), draft, start };
};

export const saveDraft = async (
  id: number | undefined,
  body: DraftRequest,
  headers: { readonly 'idempotency-key': string },
): Promise<Draft> =>
  bodyOf(
    id === undefined
      ? await shopApi.POST('/api/v1/admin/marketing/drafts', { body, headers })
      : await shopApi.PUT('/api/v1/admin/marketing/drafts/{draftId}', {
          params: { path: { draftId: id } },
          body,
          headers,
        }),
  );

export type DraftStep = 'publish' | 'activate' | 'pause' | 'end';

export const moveDraft = async (
  id: number,
  step: DraftStep,
  headers: { readonly 'idempotency-key': string },
): Promise<Draft> =>
  bodyOf(
    await shopApi.POST(`/api/v1/admin/marketing/drafts/{draftId}/${step}`, {
      params: { path: { draftId: id } },
      headers,
    }),
  );

/** One file at a time, as the server takes them. */
export const uploadAsset = async (file: File): Promise<Asset> => {
  const body = new FormData();
  body.append('file', file);
  // The client sends JSON only, and the API describes no body for this upload.
  const response = await fetch('/api/v1/admin/marketing/assets', { method: 'POST', body });
  const answer: unknown = await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiProblem(response, answer as ConstructorParameters<typeof ApiProblem>[1]);
  return answer as Asset;
};
