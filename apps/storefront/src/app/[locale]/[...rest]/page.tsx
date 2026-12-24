import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { textsFor } from '@/i18n/texts';

interface IUnknownPageProps {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: IUnknownPageProps): Promise<Metadata> {
  const { locale } = await params;
  return { title: textsFor(locale, 'notFound')('title'), robots: { index: false } };
}

/** Every address the shop does not have: the shop's own page says so, in the language of the address. */
export default function UnknownPage(): never {
  notFound();
}
