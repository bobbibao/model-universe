import { type Server } from '../src/recording/options.ts';

/** Where the storefront, the admin and the local fakes run. The new admin may have an address of its own. */
export const STORE_URL = process.env.STORE_URL ?? 'http://localhost:6150';
export const ADMIN_URL = process.env.ADMIN_URL ?? STORE_URL;
export const OUTSIDE_URL = process.env.OUTSIDE_URL ?? 'http://localhost:6151';
/** `SERVER=new` when the API behind the storefront is the new server. */
export const SERVER: Server = process.env.SERVER === 'new' ? 'new' : 'today';
