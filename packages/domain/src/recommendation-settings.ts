/** How the shop chooses recommended products until somebody changes it. Only the proportion of the weights matters. */
export const DEFAULT_RECOMMENDATION_SETTINGS = {
  isEnabled: true,
  weights: { relevance: 35, preference: 25, cooccurrence: 20, popularity: 10, business: 10 },
  maxPerBrandScale: 2,
  preferInStockPreowned: true,
  budgetRatio: 0.85,
  defaultLimit: 10,
  enableFreeshipGapAddons: true,
};
