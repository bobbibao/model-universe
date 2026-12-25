import {
  getPublicProduct,
  listFeaturedProducts,
  listProducts,
  type ProductCardView,
} from '@/features/catalog/utils/data';
import { getStorefrontEnv } from '@/lib/shop/env';
import { readPhotoFacts } from './photo-facts';

const MAX_PHOTOS = 12;
const SELLERS = 60;
const SHARP_MIN_PX = 600;
const LEAD_MIN_PX = 800;
/** In how many galleries the large first photo is looked for. */
const LEAD_GALLERIES = 8;
const KEEP_MS = 10 * 60_000;

export interface IShowcasePhoto {
  readonly src: string;
  readonly alt: string;
  readonly href: string;
}

const photoOf = ({ name, slug, imageUrl }: ProductCardView, src = imageUrl): IShowcasePhoto => ({
  ...{ src, alt: name },
  href: `/san-pham/${slug}`,
});

/** Models in stock with a photo of the shop itself, no picture of a supplier: featured ones first, then best sellers. */
const listModels = async (isOwn: (src: string) => boolean): Promise<readonly ProductCardView[]> => {
  const [featured, { items: sellers }] = await Promise.all([
    listFeaturedProducts(),
    listProducts({ isInStock: 'true', sort: 'best_selling', perPage: SELLERS }),
  ]);
  const byPhoto = new Map(
    [...sellers, ...featured]
      .filter(({ imageUrl, stock }) => isOwn(imageUrl) && stock > 0)
      .map((product) => [product.imageUrl, product]),
  );
  const order = [...new Set([...featured, ...sellers].map(({ imageUrl }) => imageUrl))];
  return order
    .map((src) => byPhoto.get(src))
    .filter((product) => product !== undefined)
    .slice(0, MAX_PHOTOS * 4);
};

/** The sharpest dark photo of the first models, upright or square: it is shown large. */
const findLead = async (
  models: readonly ProductCardView[],
  isOwn: (src: string) => boolean,
): Promise<{ readonly product: ProductCardView; readonly src: string } | undefined> => {
  const choices = await Promise.all(
    models.map(async (product) => {
      const gallery = await getPublicProduct(String(product.id)).catch(() => null);
      const sources = [...new Set([product.imageUrl, ...(gallery?.images ?? [])])].filter(isOwn);
      return Promise.all(sources.map(async (src) => ({ product, src, ...(await readPhotoFacts(src)) })));
    }),
  );
  const shortSide = ({ width, height }: { readonly width: number; readonly height: number }) => Math.min(width, height);
  return choices
    .flat()
    .filter((photo) => {
      const { width, height, isLight } = photo;
      return !isLight && shortSide(photo) >= LEAD_MIN_PX && height >= width * 0.75 && height <= width * 1.5;
    })
    .toSorted((one, other) => shortSide(other) - shortSide(one) || other.height - one.height)[0];
};

const choosePhotos = async (mediaUrl: string): Promise<readonly IShowcasePhoto[]> => {
  const isOwn = (src: string): boolean => src.startsWith(`${mediaUrl}/`);
  const models = await listModels(isOwn);
  const judged = await Promise.all(
    models.map(async (product) => ({ product, ...(await readPhotoFacts(product.imageUrl)) })),
  );
  const rank = ({ width, height, isLight }: (typeof judged)[number]): number =>
    (isLight ? 2 : 0) + (Math.min(width, height) >= SHARP_MIN_PX ? 0 : 1);
  const ordered = judged.toSorted((one, other) => rank(one) - rank(other)).map(({ product }) => product);
  const lead = await findLead(ordered.slice(0, LEAD_GALLERIES), isOwn);
  const rest = ordered.filter((product) => product !== lead?.product).map((product) => photoOf(product));
  return [...(lead ? [photoOf(lead.product, lead.src)] : []), ...rest].slice(0, MAX_PHOTOS);
};

let kept: { readonly at: number; readonly photos: readonly IShowcasePhoto[] } | undefined;

/**
 * Photos the shop took itself, one of each model in stock: a large dark one first, then dark ones before those on a
 * white backdrop. Chosen again every ten minutes; none when the catalog cannot be read.
 */
export const getShowcasePhotos = async (limit: number): Promise<readonly IShowcasePhoto[]> => {
  const { mediaUrl } = getStorefrontEnv();
  if (mediaUrl === undefined) return [];
  if (!kept || Date.now() - kept.at > KEEP_MS) {
    const photos = await choosePhotos(mediaUrl).catch(() => []);
    if (photos.length === 0) return [];
    kept = { at: Date.now(), photos };
  }
  return kept.photos.slice(0, limit);
};
