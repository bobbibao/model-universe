import { createNavigation } from 'next-intl/navigation';
import type { ComponentProps } from 'react';
import { routing } from './routing';

const { Link: LocaleLink, usePathname, useRouter } = createNavigation(routing);
export { usePathname, useRouter };

/** Loads the next page on the press, as the first shop does: each page in view loaded ahead costs a slow phone 20 KB. */
export const Link = (props: ComponentProps<typeof LocaleLink>) => <LocaleLink prefetch={false} {...props} />;
