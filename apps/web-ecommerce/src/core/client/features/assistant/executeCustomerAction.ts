'use client';

import ProductApi from '@/core/client/api/Product';
import WishlistApi from '@/core/client/api/Wishlist';
import ContactApi from '@/core/client/api/Contact';
import ReviewApi from '@/core/client/api/Review';
import { celebratePoints } from '@/core/client/features/loyalty/celebratePoints';
import OrderApi from '@/core/client/api/Order';
import ReturnApi from '@/core/client/api/Return';
import UserApi from '@/core/client/api/User';
import AuthApi from '@/core/client/api/Auth';
import CouponApi from '@/core/client/api/Coupon';
import CartApi from '@/core/client/api/Cart';
import { parseCustomerAction } from '@/shared/customer-assistant-policy';
import type { CustomerAction } from '@/shared/types/customer-assistant';
import type { CouponPreview } from '@/shared/types/order';
import type { useCart } from '@/shared/client/providers/CartProvider';

type Context = {
  cart: ReturnType<typeof useCart>;
  push: (path: string) => void;
  setCoupon: (coupon: CouponPreview | null) => void;
  refreshUser: () => Promise<void>;
  translate: (key: string, values?: Record<string, string | number>) => string;
};
export async function executeCustomerAction(raw: CustomerAction, context: Context): Promise<string> {
  const t = context.translate;
  const requireResult = <T>(value: T | undefined | false): T => {
    if (value === undefined || value === false) throw new Error(t('apiFailed'));
    return value;
  };
  const action = parseCustomerAction(raw);
  if (!action) throw new Error(t('invalid'));
  const { cart, push } = context;
  switch (action.kind) {
    case 'navigate':
      push(action.path!);
      return t('opened');
    case 'cart_add':
    case 'cart_update':
    case 'wishlist_add': {
      const product = requireResult(await ProductApi.getProduct(action.productId!));
      if (action.kind === 'wishlist_add') {
        requireResult(await WishlistApi.addItem(product.id));
        break;
      }
      const existing = cart.entries.find(({ item }) => item.productId === product.id);
      const otherQuantity = action.kind === 'cart_add' ? (existing?.item.quantity ?? 0) : 0;
      if (otherQuantity + action.quantity! > product.stock)
        throw new Error(t('stockExceeded', { stock: product.stock }));
      if (action.kind === 'cart_update') {
        if (!existing) throw new Error(t('missingLine'));
        cart.updateQuantity(product.id, action.quantity!);
      } else requireResult(cart.addItem(product, action.quantity!));
      return action.kind === 'cart_add'
        ? t('added', { quantity: action.quantity!, name: product.name })
        : t('updated', { quantity: action.quantity!, name: product.name });
    }
    case 'cart_remove':
      if (!cart.entries.some(({ item }) => item.productId === action.productId)) throw new Error(t('notInBag'));
      cart.removeItem(action.productId!);
      return t('removed');
    case 'cart_clear':
      cart.clearCart();
      context.setCoupon(null);
      return t('cleared');
    case 'wishlist_remove': {
      const wishlist = requireResult(await WishlistApi.getWishlist());
      if (!wishlist.some((item) => item.id === action.wishlistItemId))
        throw new Error(t('notInWishlist'));
      requireResult(await WishlistApi.removeItem(action.wishlistItemId!));
      break;
    }
    case 'apply_coupon': {
      const quote = requireResult(
        await CartApi.getQuote(
          cart.entries.map(({ item }) => ({ productId: item.productId, quantity: item.quantity })),
        ),
      );
      if (!quote.itemCount || quote.hasIssues) throw new Error(t('checkBag'));
      const coupon = requireResult(await CouponApi.validateCoupon(action.code!, quote.subtotal));
      context.setCoupon(coupon);
      return t('couponApplied', { code: coupon.code });
    }
    case 'contact':
      requireResult(
        await ContactApi.sendMessage({
          name: action.name || '',
          email: action.email || '',
          phone: action.phone || '',
          company: action.company || '',
          message: action.message || '',
        }),
      );
      break;
    case 'review': {
      const eligibility = requireResult(await ReviewApi.getEligibility(action.productId!));
      if (!eligibility.canReview) throw new Error(eligibility.reason || t('notReviewEligible'));
      if (!action.rating) throw new Error(t('chooseActualRating'));
      const reward = requireResult(
        (await ReviewApi.createReview({
          productId: action.productId!,
          rating: action.rating,
          title: action.title || '',
          content: action.content || '',
        })) ?? undefined,
      );
      celebratePoints({ points: reward.points, balance: reward.balance });
      break;
    }
    case 'cancel_order':
      // The shopper confirmed the cancellation in the assistant; their own words are the note when given.
      requireResult(
        await OrderApi.cancelMyOrder(action.orderId!, {
          reason: action.note && action.note.trim().length >= 10 ? 'other' : 'changed_mind',
          note: action.note?.trim() || undefined,
        }),
      );
      break;
    case 'return_request':
      requireResult(
        await ReturnApi.createReturn({ orderId: action.orderId!, items: action.returnItems!, note: action.note || '' }),
      );
      break;
    case 'update_profile': {
      const changes: { firstName?: string; lastName?: string; phone?: string; address?: string } = {};
      for (const key of ['firstName', 'lastName', 'phone', 'address'] as const)
        if (action[key] !== undefined) changes[key] = action[key];
      requireResult(await UserApi.updateProfile(changes));
      await context.refreshUser();
      break;
    }
    case 'logout':
      requireResult(await AuthApi.logout());
      await context.refreshUser();
      push('/');
      return t('signedOut');
    default:
      throw new Error(t('checkoutConfirmation'));
  }
  window.dispatchEvent(
    new CustomEvent('store:customer-action', { detail: { kind: action.kind, productId: action.productId } }),
  );
  return (
    (
      {
        wishlist_add: t('wishlistAdded'),
        wishlist_remove: t('wishlistRemoved'),
        contact: t('contactSent'),
        review: t('reviewPosted'),
        cancel_order: t('orderCancelled', { id: action.orderId! }),
        return_request: t('returnRequested', { id: action.orderId! }),
        update_profile: t('profileUpdated'),
      } as Partial<Record<CustomerAction['kind'], string>>
    )[action.kind] || t('completed')
  );
}
