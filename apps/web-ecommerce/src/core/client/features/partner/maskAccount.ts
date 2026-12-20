// Mask on the characters people typed, not the spaces they grouped them with ("0333 222 111" ends in 2111).
export const masked = (value: string) => {
  const compact = value.replace(/\s+/g, '');
  return compact.length > 4 ? `•••• ${compact.slice(-4)}` : value;
};
