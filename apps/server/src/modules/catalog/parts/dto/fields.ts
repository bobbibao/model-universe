import { z } from 'zod';
import { POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';

export const MAX_LINE = 255;
export const MAX_NAME = 120;
export const MAX_TEXT = 20_000;
export const MAX_IMAGES = 10;

export const bodyIdSchema = z.int().min(1).max(POSTGRES_INTEGER_MAX);
/** 0 is a price nobody entered yet. */
export const priceSchema = z.int().min(0).max(POSTGRES_INTEGER_MAX);
export const lineSchema = (maxLength = MAX_LINE) => z.string().trim().min(1).max(maxLength);
/** An empty text is none. */
export const optionalText = (maxLength = MAX_LINE) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullable()
    .default(null)
    .transform((text) => (text === '' ? null : text));

/** Uploaded to the shop, part of the first catalog, or on the web. */
export const pictureUrlSchema = lineSchema().refine(
  (url) => /^(\/uploads\/|\/images\/catalog\/|https?:\/\/[^\s/])/.test(url),
  { error: 'Choose an uploaded picture or a web address.' },
);
export const optionalPictureSchema = pictureUrlSchema.nullable().default(null);

/** What somebody types into a search box. */
export const searchSchema = z.string().trim().max(MAX_LINE);
const MAX_CHOICES = 50;
/** `?brandName=a&brandName=b`, or one alone. */
export const choicesOf = <T extends z.ZodType>(choice: T) =>
  z
    .union([z.array(choice).max(MAX_CHOICES), choice])
    .default([])
    .transform((chosen): z.output<T>[] => [...new Set((Array.isArray(chosen) ? chosen : [chosen]) as z.output<T>[])]);
/** An amount in a query. */
export const amountQuerySchema = z.coerce.number().int().min(0).max(POSTGRES_INTEGER_MAX);

export const pageFields = { page: z.int(), perPage: z.int(), total: z.int() };
