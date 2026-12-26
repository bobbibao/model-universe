import { z } from 'zod';
import type { ISaveOriginInput } from '../../application/settings/commands/save-origin/save-origin.command.js';
import type { IDeliverySetup } from '../../application/settings/queries/get-delivery-setup/get-delivery-setup.query.js';
import { DEFAULT_LEAD_HOURS, type IShowroom, VIEW_CONFIGS } from '../../domain/settings/delivery-setup.js';
import { DEFAULT_PACKING_CONFIG, type IPackingConfig } from '../../domain/packing/packing-config.js';

const whole = (min: number, max: number) => z.int().min(min).max(max);
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  text(max)
    .nullish()
    .transform((value) => (value === '' ? null : (value ?? null)));
const typedText = (max: number) =>
  text(max)
    .optional()
    .transform((value) => (value === '' ? undefined : value));

const boxFields = {
  lengthCm: whole(1, 200),
  widthCm: whole(1, 200),
  heightCm: whole(1, 200),
  weightGram: whole(1, 50_000),
};

export const saveOriginSchema = z
  .object({
    warehouseCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,40}$/, 'Choose the pickup warehouse.'),
    viewConfig: z.enum(VIEW_CONFIGS).default('1'),
    defaultPackage: z.object(boxFields),
    autoCreate: z.boolean().default(true),
    /** Used only without SuperAI, which describes its warehouses itself. */
    warehouseName: typedText(120),
    phone: typedText(20),
    address: typedText(255),
    communeName: typedText(120),
    districtName: typedText(120),
    provinceName: typedText(120),
  })
  .transform(({ warehouseCode, viewConfig, defaultPackage, autoCreate, ...typed }): ISaveOriginInput => ({
    warehouseCode,
    viewConfig,
    defaultPackage,
    autoCreate,
    typed: Object.fromEntries(Object.entries(typed).filter(([, value]) => value !== undefined)),
  }));
export type SaveOriginDto = z.output<typeof saveOriginSchema>;

export const originResponseSchema = z.object({
  warehouseCode: z.string(),
  warehouseName: z.string(),
  phone: z.string().nullable(),
  address: z.string(),
  communeName: z.string(),
  districtName: z.string(),
  provinceName: z.string(),
  viewConfig: z.enum(VIEW_CONFIGS),
  defaultPackage: z.object(boxFields),
  autoCreate: z.boolean(),
});

export const saveShowroomSchema = z.object({
  name: text(120).min(1),
  address: text(255).min(4),
  city: text(120).min(1),
  /** Customers call it, so it has to be a number. */
  phone: optionalText(20).refine((phone) => phone === null || /^\+?[0-9\s.-]{8,15}$/.test(phone), {
    error: 'Enter the phone number with digits only, for example 0901234567.',
  }),
  openingHours: optionalText(200),
  directions: optionalText(500),
  latitude: z.number().min(8).max(24).nullable().default(null),
  longitude: z.number().min(102).max(110).nullable().default(null),
  leadHours: whole(1, 168).default(DEFAULT_LEAD_HOURS),
}) satisfies z.ZodType<IShowroom>;
export type SaveShowroomDto = z.output<typeof saveShowroomSchema>;

export const showroomResponseSchema = z.object({
  name: z.string(),
  address: z.string(),
  city: z.string(),
  phone: z.string().nullable(),
  openingHours: z.string().nullable(),
  directions: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  leadHours: z.int(),
});

/** Without one until an admin sets the warehouse or the showroom. */
export const showroomAnswerSchema = z.object({ showroom: showroomResponseSchema.nullable() });

const ruleSchema = z.object({
  /** `default`, or the id of a carrier at SuperAI. */
  key: z.string().regex(/^(default|\d{1,4})$/),
  maxWeightGram: whole(500, 100_000),
  maxSideCm: whole(10, 300),
  maxSumCm: whole(20, 600),
  volumetricDivisor: whole(1000, 10_000),
  verified: z.boolean().default(false),
});
const editableSettings = {
  paddingCm: whole(0, 10),
  wrapCm: whole(0, 5),
  maxStackLoadGram: whole(0, 50_000),
  handlingVndPerParcel: whole(0, 1_000_000),
  splitPenaltyVnd: whole(0, 1_000_000),
  maxParcelsPerOrder: whole(1, 10),
};
const typicalBoxSchema = z.object({ ...boxFields, orientation: z.enum(['flat', 'any']).default('flat') });

export const savePackingSchema = z
  .object({ settings: z.object(editableSettings), carriers: z.array(ruleSchema).max(50), fallback: typicalBoxSchema })
  .transform(({ settings, carriers, fallback }, context): IPackingConfig => {
    const byKey = Object.fromEntries(carriers.map(({ key, ...rule }) => [key, rule]));
    const { default: base } = byKey;
    if (!base) {
      context.addIssue({ code: 'custom', path: ['carriers'], message: 'Keep the limits of the default carrier.' });
      return z.NEVER;
    }
    return {
      settings: { ...DEFAULT_PACKING_CONFIG.settings, ...settings },
      carriers: { ...byKey, default: base },
      fallback,
    };
  });
export type SavePackingDto = z.output<typeof savePackingSchema>;

export const packingResponseSchema = z.object({
  settings: z.object({ ...editableSettings, minSupportRatio: z.number(), maxUnits: z.int() }),
  carriers: z.array(ruleSchema),
  fallback: typicalBoxSchema,
});

/** The carriers as a list, the way the page edits them. */
export const toPackingView = ({ settings, carriers, fallback }: IPackingConfig) => ({
  settings,
  carriers: Object.entries(carriers).map(([key, rule]) => ({ key, ...rule })),
  fallback,
});

const cartonSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,32}$/, 'Use 2 to 32 letters, digits or dashes.'),
  name: text(80).min(1),
  innerLengthCm: whole(1, 200),
  innerWidthCm: whole(1, 200),
  innerHeightCm: whole(1, 200),
  outerLengthCm: whole(1, 210),
  outerWidthCm: whole(1, 210),
  outerHeightCm: whole(1, 210),
  tareWeightGram: whole(0, 10_000),
  costVnd: whole(0, 1_000_000),
  maxLoadGram: whole(100, 100_000),
  isActive: z.boolean().default(true),
});
export const saveCartonSchema = cartonSchema.refine(
  (carton) =>
    carton.outerLengthCm >= carton.innerLengthCm &&
    carton.outerWidthCm >= carton.innerWidthCm &&
    carton.outerHeightCm >= carton.innerHeightCm,
  { path: ['outerLengthCm'], error: 'The outside of a carton is not smaller than its inside.' },
);
export type SaveCartonDto = z.output<typeof saveCartonSchema>;
export const cartonsResponseSchema = z.array(cartonSchema);

export const deliverySetupResponseSchema = z.object({
  origin: originResponseSchema.nullable(),
  showroom: showroomResponseSchema.nullable(),
  packing: packingResponseSchema,
  cartons: cartonsResponseSchema,
  carrier: z.object({
    isEnabled: z.boolean(),
    mode: z.enum(['live', 'simulate']),
    isWebhookRegistered: z.boolean(),
    warehouses: z.array(
      originResponseSchema
        .pick({ phone: true, address: true, communeName: true, districtName: true, provinceName: true })
        .extend({ code: z.string(), name: z.string(), isActive: z.boolean() }),
    ),
  }),
});
export const toDeliverySetupView = (setup: IDeliverySetup) => ({ ...setup, packing: toPackingView(setup.packing) });
