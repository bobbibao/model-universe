/** 1250 basis points are 12,5%. */
export const percentText = (bps: number): string =>
  `${(bps / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;

/** One digit after the point, as in the files of the reports. */
export const roundOne = (value: number): number => Math.round(value * 10) / 10;
