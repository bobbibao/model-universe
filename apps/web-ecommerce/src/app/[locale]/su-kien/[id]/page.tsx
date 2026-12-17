import type { Metadata } from 'next';
import StoreLayout from '@/components/Layouts/StoreLayout';
import SaleEventPage from '@/core/client/features/sales/SaleEventPage';
import { isEnglish } from '@/shared/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const en = isEnglish((await params).locale);
  return en
    ? {
        title: 'Model kit sale event | Model Universe',
        description: 'Model kits on sale in a Model Universe sale event, from real stock.',
      }
    : {
        title: 'Sự kiện sale mô hình | Model Universe',
        description: 'Mô hình đang giảm giá trong sự kiện sale của Model Universe, tồn kho thực.',
      };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <StoreLayout>
      <SaleEventPage id={Number((await params).id)} />
    </StoreLayout>
  );
}
