export type CustomerOverview = { total: number; new30Days: number; purchased: number; repeat: number };
export type OrderOverview = {
  processing: number;
  // Orders waiting for the shop's confirmation (paid or COD, no cancellation request).
  toConfirm: number;
  shipping: number;
  receivableVnd: number;
  unpaidOrders: number;
  cancellationRequests: number;
};
