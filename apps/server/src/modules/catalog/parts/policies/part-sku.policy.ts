const SHOP = 'UM';
const PARTS = 'DL';
const MIN_DIGITS = 4;

/** `UM-DL-VK-0001`: the shop, loose parts, the group and the number in the group. */
export const partSku = (groupCode: string, number: number): string =>
  [SHOP, PARTS, groupCode, String(number).padStart(MIN_DIGITS, '0')].join('-');
