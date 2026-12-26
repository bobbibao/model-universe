/** The ports and accounts of `pnpm dev` (`tooling/dev/src/settings.ts`). */
export const SHOP_URL = process.env.SHOP_URL ?? 'http://localhost:6050';
export const ADMIN_URL = process.env.ADMIN_URL ?? 'http://localhost:6051';

export const OWNER = { email: 'admin@dev.example', password: 'Dev-admin-password' } as const;
const CUSTOMER_PASSWORD = 'Customer@123';
/** Each width shops with an account of its own. */
export const customerOf = (width: string) => ({
  email: width === 'phone' ? 'customer1@example.com' : 'customer2@example.com',
  password: CUSTOMER_PASSWORD,
});

/** How long one answer may take. */
export const ANSWER_MS = Number(process.env.AI_ANSWER_SECONDS ?? 90) * 1000;
