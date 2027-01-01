/** The public ids of the accounts that measure ads; none loads without its id. */
export interface ITagIds {
  readonly metaPixelId: string | undefined;
  readonly googleTagId: string | undefined;
  readonly tiktokPixelId: string | undefined;
  /** Of the purchase that Google Ads counts. */
  readonly googleAdsConversionLabel: string | undefined;
}

/** Without a tag the shop sets no cookie that needs a consent, so it asks for none. */
export const hasTags = ({ metaPixelId, googleTagId, tiktokPixelId }: ITagIds): boolean =>
  [metaPixelId, googleTagId, tiktokPixelId].some((id) => id !== undefined);

export interface ITag {
  readonly key: 'meta' | 'google' | 'tiktok';
  /** A script to load first. */
  readonly source?: string;
  /** The start code of the platform. It counts the first page. */
  readonly code: string;
}

export const tagsOf = ({ metaPixelId, googleTagId, tiktokPixelId }: ITagIds): readonly ITag[] => [
  ...(metaPixelId === undefined
    ? []
    : [
        {
          key: 'meta' as const,
          code: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');fbq('track','PageView');`,
        },
      ]),
  ...(googleTagId === undefined
    ? []
    : [
        {
          key: 'google' as const,
          source: `https://www.googletagmanager.com/gtag/js?id=${googleTagId}`,
          code: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${googleTagId}');`,
        },
      ]),
  ...(tiktokPixelId === undefined
    ? []
    : [
        {
          key: 'tiktok' as const,
          code: `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tiktokPixelId}');ttq.page();}(window,document,'ttq');`,
        },
      ]),
];
