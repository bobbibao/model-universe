import type { ConfigService } from '@nestjs/config';
import type { Env } from '#platform/config/env.schema.js';
import type { AdPlatforms, IAdPlatform, PlatformMode } from '../application/ads/ports/ad-platform.interface.js';
import type {
  ConversionAccounts,
  IConversionAccount,
} from '../application/conversions/ports/conversion-account.interface.js';
import type { IFacebookPage } from '../application/posts/ports/facebook-page.interface.js';
import type { AdPlatformName } from '../domain/shared/capability.js';
import { GoogleConversionAccount } from './conversions/google-conversion.account.js';
import { MetaConversionAccount } from './conversions/meta-conversion.account.js';
import { TiktokConversionAccount } from './conversions/tiktok-conversion.account.js';
import { FacebookGraphPage, type IFacebookPageOptions } from './facebook/facebook-graph.page.js';
import type { IGoogleAdsAccount } from './google/google-ads.client.js';
import { GoogleAdsPlatform } from './google/google-ads.platform.js';
import { type IMetaAdsOptions, MetaAdsPlatform } from './meta/meta-ads.platform.js';
import { SimulatedAdPlatform } from './simulated/simulated-ad.platform.js';
import { SimulatedFacebookPage } from './simulated/simulated-facebook.page.js';
import { type ITiktokAdsOptions, TiktokAdsPlatform } from './tiktok/tiktok-ads.platform.js';
import { unconnectedAdPlatform, unconnectedFacebookPage } from './unconnected.js';

type Config = ConfigService<Env, true>;
type ModeVariable = 'CONVERSIONS_MODE' | 'FACEBOOK_PAGE_MODE' | 'META_ADS_MODE' | 'GOOGLE_ADS_MODE' | 'TIKTOK_ADS_MODE';

/** `null` when a value is missing. */
const complete = <T extends object>(required: { readonly [Name in keyof T]: string | undefined }):
  { readonly [Name in keyof T]: string } | null => {
  const isComplete = (values: object): values is { readonly [Name in keyof T]: string } =>
    Object.values(values).every(Boolean);
  return isComplete(required) ? required : null;
};

/**
 * The real shop never simulates: an account with all its keys is live, any other is off. Development and tests simulate,
 * unless `<NAME>_MODE=live` asks for the real account; then its keys are needed.
 */
const modeOf = (config: Config, variable: ModeVariable, hasKeys: boolean): PlatformMode => {
  if (config.get('NODE_ENV', { infer: true }) === 'production') return hasKeys ? 'live' : 'off';
  const mode = config.get(variable, { infer: true });
  if (mode === 'live' && !hasKeys) throw new Error(`${variable}=live needs the keys of the account.`);
  return mode;
};

const graphVersion = (config: Config): string => config.get('META_GRAPH_API_VERSION', { infer: true });

const facebookKeys = (config: Config): IFacebookPageOptions | null => {
  const keys = complete<Pick<IFacebookPageOptions, 'pageId' | 'accessToken'>>({
    pageId: config.get('FACEBOOK_PAGE_ID', { infer: true }),
    accessToken: config.get('FACEBOOK_PAGE_ACCESS_TOKEN', { infer: true }),
  });
  return keys && { ...keys, version: graphVersion(config) };
};

const metaKeys = (config: Config): IMetaAdsOptions | null => {
  const keys = complete<Pick<IMetaAdsOptions, 'accessToken' | 'adAccountId' | 'pageId'>>({
    accessToken: config.get('META_ACCESS_TOKEN', { infer: true }),
    adAccountId: config.get('META_AD_ACCOUNT_ID', { infer: true }),
    pageId: config.get('FACEBOOK_PAGE_ID', { infer: true }),
  });
  return keys && { ...keys, pixelId: config.get('META_PIXEL_ID', { infer: true }), version: graphVersion(config) };
};

const googleKeys = (config: Config): IGoogleAdsAccount | null => {
  const keys = complete<
    Pick<IGoogleAdsAccount, 'clientId' | 'clientSecret' | 'developerToken' | 'refreshToken' | 'customerId'>
  >({
    clientId: config.get('GOOGLE_ADS_CLIENT_ID', { infer: true }),
    clientSecret: config.get('GOOGLE_ADS_CLIENT_SECRET', { infer: true }),
    developerToken: config.get('GOOGLE_ADS_DEVELOPER_TOKEN', { infer: true }),
    refreshToken: config.get('GOOGLE_ADS_REFRESH_TOKEN', { infer: true }),
    customerId: config.get('GOOGLE_ADS_CUSTOMER_ID', { infer: true }),
  });
  return keys && { ...keys, loginCustomerId: config.get('GOOGLE_ADS_LOGIN_CUSTOMER_ID', { infer: true }) };
};

const tiktokKeys = (config: Config): ITiktokAdsOptions | null => {
  const keys = complete<Pick<ITiktokAdsOptions, 'accessToken' | 'advertiserId' | 'identityId'>>({
    accessToken: config.get('TIKTOK_ACCESS_TOKEN', { infer: true }),
    advertiserId: config.get('TIKTOK_ADVERTISER_ID', { infer: true }),
    identityId: config.get('TIKTOK_IDENTITY_ID', { infer: true }),
  });
  return keys && { ...keys, pixelId: config.get('TIKTOK_PIXEL_ID', { infer: true }) };
};

const connect = <TKeys, TAccount>(
  mode: PlatformMode,
  keys: TKeys | null,
  accounts: { readonly live: (keys: TKeys) => TAccount; readonly fake: () => TAccount; readonly off: () => TAccount },
): TAccount =>
  mode === 'live' && keys !== null ? accounts.live(keys) : mode === 'fake' ? accounts.fake() : accounts.off();

export const createFacebookPage = (config: Config): IFacebookPage => {
  const keys = facebookKeys(config);
  return connect<IFacebookPageOptions, IFacebookPage>(modeOf(config, 'FACEBOOK_PAGE_MODE', keys !== null), keys, {
    live: (options) => new FacebookGraphPage(options),
    fake: () => new SimulatedFacebookPage(),
    off: unconnectedFacebookPage,
  });
};

export const createAdPlatforms = (config: Config): AdPlatforms => {
  const meta = metaKeys(config);
  const google = googleKeys(config);
  const tiktok = tiktokKeys(config);
  return {
    meta: connect<IMetaAdsOptions, IAdPlatform>(modeOf(config, 'META_ADS_MODE', meta !== null), meta, {
      live: (options) => new MetaAdsPlatform(options),
      fake: () => new SimulatedAdPlatform('meta'),
      off: () => unconnectedAdPlatform('Meta'),
    }),
    google: connect<IGoogleAdsAccount, IAdPlatform>(modeOf(config, 'GOOGLE_ADS_MODE', google !== null), google, {
      live: (options) => new GoogleAdsPlatform(options),
      fake: () => new SimulatedAdPlatform('google'),
      off: () => unconnectedAdPlatform('Google Ads'),
    }),
    tiktok: connect<ITiktokAdsOptions, IAdPlatform>(modeOf(config, 'TIKTOK_ADS_MODE', tiktok !== null), tiktok, {
      live: (options) => new TiktokAdsPlatform(options),
      fake: () => new SimulatedAdPlatform('tiktok'),
      off: () => unconnectedAdPlatform('TikTok'),
    }),
  };
};

const simulatedConversions: IConversionAccount = { mode: 'fake', send: () => Promise.resolve() };

/**
 * Where purchases are reported. In production a platform is there with its key and missing without it; elsewhere the
 * ones with a pixel are simulated, unless `CONVERSIONS_MODE=live`.
 */
export const createConversionAccounts = (config: Config): ConversionAccounts => {
  const accounts = new Map<AdPlatformName, IConversionAccount>();
  const connectTo = (platform: AdPlatformName, live: IConversionAccount | null): void => {
    const mode = modeOf(config, 'CONVERSIONS_MODE', live !== null);
    if (mode === 'live' && live) accounts.set(platform, live);
    if (mode === 'fake') accounts.set(platform, simulatedConversions);
  };

  const metaPixel = config.get('META_PIXEL_ID', { infer: true });
  if (metaPixel) {
    const token = config.get('META_CAPI_TOKEN', { infer: true });
    const version = graphVersion(config);
    connectTo('meta', token ? new MetaConversionAccount({ pixelId: metaPixel, token, version }) : null);
  }
  const conversionActionId = config.get('GOOGLE_ADS_CONVERSION_ACTION_ID', { infer: true });
  if (conversionActionId) {
    const keys = googleKeys(config);
    connectTo('google', keys && new GoogleConversionAccount({ ...keys, conversionActionId }));
  }
  const tiktokPixel = config.get('TIKTOK_PIXEL_ID', { infer: true });
  if (tiktokPixel) {
    const token = config.get('TIKTOK_EVENTS_TOKEN', { infer: true });
    connectTo('tiktok', token ? new TiktokConversionAccount({ pixelId: tiktokPixel, token }) : null);
  }
  return accounts;
};
