/** 1250 basis points are 12,5%. */
export const percentText = (bps: number): string =>
  `${(bps / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
