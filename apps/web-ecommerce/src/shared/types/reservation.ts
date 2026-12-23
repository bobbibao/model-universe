import type { ReservationStatus } from '../reservation';

export interface Reservation {
  id: number;
  onlinePayment?: boolean;
  transfer?: {
    memo: string;
    account: { bankName: string; accountNumber: string; accountHolder: string } | null;
  };
  productId: number;
  productName: string;
  imageUrl: string;
  quantity: number;
  // Staff views only: whose hold it is.
  customer?: { id: number; name: string; email: string; phone: string | null } | null;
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
  evidence?: { id: number; originalName: string }[];
  // The customer's request to receive the held model (status delivery_requested).
  deliveryMethod?: 'delivery' | 'pickup' | null;
  shipping?: { recipientName: string; phone: string; address: string; city: string; note?: string | null } | null;
  payments?: { id: number; kind: string; amountVnd: number; externalReference: string; createdAt: string }[];
  events?: { id: number; action: string; reason: string | null; createdAt: string }[];
}
