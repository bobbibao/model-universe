import type { LoyaltyEntry } from './loyalty';
// One customer as the admin sees it (GET /admin/users/:id/profile, CustomerProfileService.detail).

// Where a phone or address was seen: the account itself, an order, the customer's address book, a hold delivered by
// courier, or a message sent through the contact form.
export type ContactSource = 'profile' | 'order' | 'address_book' | 'reservation' | 'contact';

export interface CustomerProfile {
  account: {
    id: number;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    address: string | null;
    gender: 'M' | 'F' | null;
    role: 'USER' | 'ADMIN' | 'STAFF';
    isActive: boolean;
    avatar: string | null;
    googleLinked: boolean;
    createdAt: string;
    updatedAt: string;
  };
  stats: {
    orders: number;
    delivered: number;
    open: number;
    cancelled: number;
    spentVnd: number;
    averageOrderVnd: number | null;
    discountVnd: number;
    firstOrderAt: string | null;
    lastOrderAt: string | null;
    lastDeliveredAt?: string | null;
    returns: number;
    wishlist: number;
  };
  loyalty: {
    tier: string;
    points: number;
    lifetime: number;
    nextTier: { name: string; points: number } | null;
    history: LoyaltyEntry[];
    entries: number;
  };
  phones: { value: string; names: string[]; sources: ContactSource[]; uses: number; lastAt: string }[];
  addresses: { value: string; sources: ContactSource[]; uses: number; lastAt: string }[];
  orders: {
    id: number;
    status: string;
    total: number;
    createdAt: string;
    deliveredAt: string | null;
    paymentStatus: string;
    fulfillmentMethod: string | null;
    salesChannel: string | null;
    couponCode: string | null;
    items: { name: string; quantity: number }[];
  }[];
  topProducts: { productId: number; name: string; quantity: number }[];
  vouchers: {
    code: string;
    title: string;
    benefitType: string;
    discountPercent: number;
    fixedAmountVnd: number | null;
    expiresAt: string;
  }[];
  reservations: {
    id: number;
    productName: string;
    status: string;
    totalVnd: number;
    paidVnd: number;
    createdAt: string;
  }[];
  returns: { id: number; orderId: number; status: string; createdAt: string }[];
  messages: { id: number; message: string; status: string; createdAt: string }[];
}
