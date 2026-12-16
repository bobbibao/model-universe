import type { ReservationStatus } from '../reservation';

export interface Reservation {
  id: number;
  productId: number;
  productName: string;
  imageUrl: string;
  quantity: number;
  totalVnd: number;
  paidVnd: number;
  remainingVnd: number;
  minimumInitialVnd: number;
  status: ReservationStatus;
  startedAt?: string;
  inventoryAllocated?: boolean;
  disputed?: boolean;
  reconciliationRequired?: boolean;
  paymentPurpose?: 'HOLD_DEPOSIT';
  acceptedTerms?: { version: string; text: string; acceptedAt: string };
  unresolvedDepositVnd?: number;
  unallocatedVnd?: number;
  operations?: import('./money-operation').MoneyOperation[];
  expiresAt?: string;
  orderId?: number;
  policyVersion: number;
  // Staff only: whose hold it is.
  customer?: { name: string; email: string; phone: string | null } | null;
  evidence?: { id: number; originalName: string }[];
  // The customer's request to receive the held model (status delivery_requested).
  deliveryMethod?: 'delivery' | 'pickup' | null;
  shipping?: { recipientName: string; phone: string; address: string; city: string; note?: string | null } | null;
  payments?: { id: number; kind: string; amountVnd: number; externalReference: string; createdAt: string }[];
  events?: { id: number; action: string; reason: string; createdAt: string }[];
}
