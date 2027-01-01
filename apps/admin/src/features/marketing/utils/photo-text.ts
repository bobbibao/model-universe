import type { operations } from '@mu/api-client';
import type { LoaderFunctionArgs } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { loadProduct } from '../../products/utils/product';
import { recordId } from '../../../lib/api/record-id';

const PATH = '/api/v1/admin/marketing/products/{productId}/photo-text';

export type PhotoText = operations['AdminPhotoTextController_get_v1']['responses'][200]['content']['application/json'];
type Placement = PhotoText['placements'][number];
export type Place = Omit<Placement, 'photoUrl'>;
export type PhotoTextForm = Omit<PhotoText, 'priceText' | 'photos'>;

/** The proportions the server draws with, as shares of the photo. */
export const FONT_SHARES = { s: 0.07, m: 0.09, l: 0.12 } as const;
export const LINE_HEIGHT = 1.15;
export const MARGIN = 0.03;
export const PRICE_TOKEN = '{gia}';
export const MAX_LINES = 4;
export const MAX_TEXT_LENGTH = 120;
export const SCALE = { min: 0.4, max: 3 } as const;

const TOP_CENTRE = { x: 0.5, y: 0.12 } as const;
export const AUTOMATIC: Place = { ...TOP_CENTRE, scale: 1, angle: 0 };

export const photoTextPath = (productId: number): string => `/products/${productId}/photo-text`;

/** Shows a photo as a post does. */
export const postedPhotoUrl = (productId: number, photoUrl: string): string =>
  `/api/v1/admin/marketing/products/${productId}/posted-photo?${new URLSearchParams({ photoUrl }).toString()}`;

export const formOf = ({ isEnabled, text, size, placements }: PhotoText): PhotoTextForm => ({
  isEnabled,
  text,
  size,
  placements,
});

export const writtenLines = (text: string, priceText: string): string[] =>
  text
    .replaceAll(PRICE_TOKEN, priceText)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** `null` leaves the place to the server again. */
export const withPlace = (form: PhotoTextForm, photoUrl: string, place: Place | null): PhotoTextForm => ({
  ...form,
  placements: [
    ...form.placements.filter((placed) => placed.photoUrl !== photoUrl),
    ...(place ? [{ ...place, photoUrl }] : []),
  ],
});

export const loadPhotoText = async ({ params }: LoaderFunctionArgs) => {
  const productId = recordId(params.productId);
  const [product, photoText] = await Promise.all([
    loadProduct(productId),
    shopApi.GET(PATH, { params: { path: { productId } } }).then(bodyOf),
  ]);
  return { product, photoText };
};

export const savePhotoText = async (
  productId: number,
  body: PhotoTextForm,
  headers: { readonly 'idempotency-key': string },
): Promise<PhotoText> => bodyOf(await shopApi.PUT(PATH, { params: { path: { productId } }, body, headers }));

export const findPlace = async (
  productId: number,
  { text, size }: PhotoTextForm,
  photoUrl: string,
): Promise<Pick<Place, 'x' | 'y'>> =>
  bodyOf(await shopApi.POST(`${PATH}/place`, { params: { path: { productId } }, body: { photoUrl, text, size } }));
