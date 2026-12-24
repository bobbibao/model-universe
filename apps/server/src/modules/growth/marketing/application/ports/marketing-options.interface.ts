export interface IMarketingOptions {
  /** Where links and pictures of posts and ads point to, without a trailing slash. */
  readonly shopPublicUrl: string;
}

export const MARKETING_OPTIONS = Symbol('MARKETING_OPTIONS');
