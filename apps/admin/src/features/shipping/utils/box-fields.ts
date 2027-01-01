import type { IWholeFieldSpec } from '../../../components/forms/whole-fields';

export const BOX_FIELDS = [
  { key: 'weightGram', label: 'Cân nặng (g)', min: 1, max: 50_000 },
  { key: 'lengthCm', label: 'Dài (cm)', min: 1, max: 200 },
  { key: 'widthCm', label: 'Rộng (cm)', min: 1, max: 200 },
  { key: 'heightCm', label: 'Cao (cm)', min: 1, max: 200 },
] as const satisfies readonly IWholeFieldSpec<string>[];
export type BoxKey = (typeof BOX_FIELDS)[number]['key'];
