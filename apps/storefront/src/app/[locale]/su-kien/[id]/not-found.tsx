import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SaleEventOver } from '@/features/sales/pages/sale-event-page';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('sales');
  return {
    title: t('notFound'),
    description: t('ended'),
    robots: { index: false, follow: false },
  };
};

export default function SaleEventNotFound() {
  return <SaleEventOver />;
}
