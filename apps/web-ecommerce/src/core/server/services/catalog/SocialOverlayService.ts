import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Transaction } from 'sequelize';
import ProductModel from '../../database/client/models/Product.Model';
import ProductImageModel from '../../database/client/models/ProductImage.Model';
import HttpError from '../../../../shared/server/utils/HttpError';
import Logger from '../../../../shared/server/utils/logger';
import {
  OVERLAY_FONT_SHARE,
  OVERLAY_MAX_CHARS,
  OVERLAY_MAX_LINES,
  defaultOverlay,
  overlayLines,
  placementFor,
  readOverlay,
  shortPrice,
  type SocialOverlay,
} from '../../../../shared/social-overlay';
import FileStorageService, { PUBLIC_UPLOAD_PREFIX } from '../FileStorageService';
import { storedOverlay, suggestPlacement } from '../media/SocialOverlay';

const REMOTE_MAX_BYTES = 15 * 1024 * 1024;

type OverlayProduct = Pick<ProductModel, 'id' | 'price' | 'itemTypeKey' | 'socialOverlay' | 'imageUrl'>;

// The posting text of a product's photos: read and saved from the product page, drawn on the photos a post or ad sends.
export default class SocialOverlayService {
  static overlayOf(product: Pick<ProductModel, 'itemTypeKey' | 'socialOverlay'>): SocialOverlay {
    return readOverlay(product.socialOverlay) ?? defaultOverlay(product.itemTypeKey !== 'preowned');
  }

  // A stored upload's file, or null for anything else (a remote URL, a path outside the upload folder, a missing file).
  static fileOf(src: string): string | null {
    if (!src.startsWith(`${PUBLIC_UPLOAD_PREFIX}/`)) return null;
    const root = FileStorageService.getUploadRoot();
    const file = path.resolve(root, decodeURIComponent(src.slice(PUBLIC_UPLOAD_PREFIX.length + 1).split('?')[0]));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return null;
    return file;
  }

  private async product(id: number) {
    const product = await ProductModel.findByPk(id);
    if (!product) throw HttpError.notFound('Không tìm thấy sản phẩm.');
    return product;
  }

  private async photos(product: Pick<ProductModel, 'id' | 'imageUrl'>, transaction?: Transaction) {
    const gallery = await ProductImageModel.findAll({
      where: { productId: product.id },
      attributes: ['url'],
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction,
    });
    return [...new Set([product.imageUrl, ...gallery.map((image) => image.url)].filter(Boolean))];
  }

  async get(id: number) {
    const product = await this.product(id);
    return {
      overlay: SocialOverlayService.overlayOf(product),
      saved: !!readOverlay(product.socialOverlay),
      price: product.price,
      priceText: shortPrice(product.price),
      photos: await this.photos(product),
    };
  }

  async save(id: number, raw: unknown) {
    const product = await this.product(id);
    const overlay = readOverlay(raw);
    if (!overlay)
      throw HttpError.badRequest(
        `Chữ trên ảnh tối đa ${OVERLAY_MAX_LINES} dòng và ${OVERLAY_MAX_CHARS} ký tự.`,
        undefined,
        'INVALID_SOCIAL_OVERLAY',
      );
    const photos = await this.photos(product);
    overlay.positions = overlay.positions.filter((placement) => photos.includes(placement.src));
    await product.update({ socialOverlay: overlay });
    return this.get(id);
  }

  // The photo's file: a stored upload as it is; a remote photo (older products link one) downloaded once into
  // <upload root>/social/sources. Remote photos are fetched only by the running shop (NODE_ENV production), never by
  // tests. Null when there is no usable file.
  static async sourceOf(src: string): Promise<string | null> {
    const stored = SocialOverlayService.fileOf(src);
    if (stored || !/^https:\/\//i.test(src) || process.env.NODE_ENV !== 'production') return stored;
    const folder = path.join(FileStorageService.getUploadRoot(), 'social', 'sources');
    const file = path.join(folder, `${crypto.createHash('sha256').update(src).digest('hex').slice(0, 32)}.img`);
    if (fs.existsSync(file)) return file;
    const response = await fetch(src, { signal: AbortSignal.timeout(8000), redirect: 'follow' });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.startsWith('image/')) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > REMOTE_MAX_BYTES) return null;
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file, bytes);
    return file;
  }

  private async request(product: OverlayProduct, overlay: SocialOverlay, src: string, withPlacement = true) {
    const lines = overlayLines(overlay.text, product.price);
    if (!lines.length) return null;
    const file = await SocialOverlayService.sourceOf(src);
    if (!file) return null;
    const placement = withPlacement ? placementFor(overlay, src) : undefined;
    return {
      file,
      lines,
      fontShare: OVERLAY_FONT_SHARE[overlay.size],
      ...(placement
        ? { placement: { x: placement.x, y: placement.y, scale: placement.scale, angle: placement.angle } }
        : {}),
    };
  }

  // Where the given (possibly unsaved) text would go by itself on one of the product's photos.
  async suggest(id: number, raw: unknown) {
    const product = await this.product(id);
    const body = (raw ?? {}) as { src?: unknown };
    const overlay = readOverlay({ ...(raw as object), positions: [] });
    const src = typeof body.src === 'string' ? body.src : '';
    if (!overlay || !(await this.photos(product)).includes(src))
      throw HttpError.badRequest('Ảnh không thuộc sản phẩm.');
    const request = await this.request(product, overlay, src, false).catch(() => null);
    if (!request) return { x: 0.5, y: 0.12 };
    return suggestPlacement(request);
  }

  // Where one of the product's photos, as the post will carry it, can be seen (the admin's previews redirect there).
  async previewUrl(id: number, src: string): Promise<string> {
    const product = await this.product(id);
    if (!(await this.photos(product)).includes(src)) throw HttpError.notFound('Ảnh không thuộc sản phẩm.');
    return SocialOverlayService.postedUrl(product, src);
  }

  // The URL a post or ad sends for one of this product's photos: the drawn copy when the product has text on, else the
  // photo itself. A photo that cannot be drawn goes out as it is (logged), so a post is never blocked by its text.
  static async postedUrl(product: OverlayProduct, src: string): Promise<string> {
    const overlay = SocialOverlayService.overlayOf(product);
    if (!overlay.enabled) return src;
    try {
      const request = await new SocialOverlayService().request(product, overlay, src);
      return request ? await storedOverlay(request, FileStorageService.getUploadRoot()) : src;
    } catch (error) {
      Logger.WARN(`Posting text not drawn on ${src} (product ${product.id}): ${(error as Error).message}`);
      return src;
    }
  }
}
