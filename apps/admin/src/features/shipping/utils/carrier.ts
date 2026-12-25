/** The carriers behind SuperAI, by their id there. */
export const CARRIER_NAMES: Readonly<Record<string, string>> = {
  '2': 'GHN',
  '3': 'J&T Express',
  '4': 'Viettel Post',
  '6': 'BEST Express',
  '10': 'SPX Express',
  '13': 'VNPost',
};

export const carrierNameOf = (id: string | number): string => CARRIER_NAMES[String(id)] ?? `Hãng #${id}`;
