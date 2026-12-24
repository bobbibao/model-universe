const carton = (code: string, name: string, inner: [number, number, number], tareWeightGram: number) => ({
  code,
  name,
  innerLengthCm: inner[0],
  innerWidthCm: inner[1],
  innerHeightCm: inner[2],
  outerLengthCm: inner[0] + 2,
  outerWidthCm: inner[1] + 2,
  outerHeightCm: inner[2] + 2,
  tareWeightGram,
  costVnd: 0,
  maxLoadGram: 20_000,
});

/** Cartons for kit boxes, the outside 2 cm larger than the inside. */
export const CARTONS = [
  carton('C-SD', 'Thùng nhỏ (SD)', [24, 17, 12], 120),
  carton('C-HG', 'Thùng 1 HG/RG', [38, 26, 14], 220),
  carton('C-HG2', 'Thùng 2 HG/RG', [38, 26, 26], 300),
  carton('C-MG', 'Thùng 1 MG', [46, 36, 17], 350),
  carton('C-MG3', 'Thùng nhiều MG', [46, 36, 36], 500),
  carton('C-PG', 'Thùng PG', [65, 47, 23], 650),
];
