'use client';

import Api from './Api';
import type { SocialOverlay } from '@/shared/social-overlay';

export interface SocialOverlayState {
  overlay: SocialOverlay;
  saved: boolean;
  price: number;
  priceText: string;
  photos: string[];
}

const base = (productId: number) => `/admin/products/${productId}/social-overlay`;

// The posting text of a product's photos (admin product page).
export default class SocialOverlayApi {
  static async get(productId: number): Promise<SocialOverlayState | undefined> {
    try {
      return (await Api.get(base(productId))).data;
    } catch {
      return undefined;
    }
  }

  static async save(productId: number, overlay: SocialOverlay): Promise<SocialOverlayState | undefined> {
    try {
      return (await Api.put(base(productId), overlay)).data;
    } catch {
      return undefined;
    }
  }

  static async suggest(
    productId: number,
    overlay: Pick<SocialOverlay, 'enabled' | 'text' | 'size'>,
    src: string,
  ): Promise<{ x: number; y: number } | undefined> {
    try {
      return (await Api.post(`${base(productId)}/suggest`, { ...overlay, src }, { quiet: true })).data;
    } catch {
      return undefined;
    }
  }
}
