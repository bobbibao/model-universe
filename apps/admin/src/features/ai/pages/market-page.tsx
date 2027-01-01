import { ListPage, Tabs } from '@mu/ui';
import { useRef } from 'react';
import { useLoaderData, useSearchParams } from 'react-router';
import { CompetitorCampaigns } from '../components/competitor-campaigns';
import { CompetitorPrices } from '../components/competitor-prices';
import { Competitors } from '../components/competitors';
import { loadMarket } from '../utils/market';
import { Trends } from '../components/trends';

export { loadMarket as loader };

const TABS = [
  { value: 'competitors', label: 'Đối thủ' },
  { value: 'prices', label: 'Giá đối thủ' },
  { value: 'campaigns', label: 'Chương trình của đối thủ' },
  { value: 'trends', label: 'Xu hướng và sự kiện' },
];

/** What the agent knows of the market around the shop. */
export const Page = () => {
  const data = useLoaderData<typeof loadMarket>();
  const [, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLElement>(null);
  return (
    <ListPage
      ref={pageContainer}
      isFitted={data.tab !== 'trends'}
      title="Dữ liệu thị trường"
      {...(data.tab === 'trends' && {
        subtitle: 'AI đọc các dữ liệu này khi phân tích giá và khuyến mãi.',
        contentClassName: 'flex flex-col gap-4',
      })}
      tabs={
        <Tabs
          items={TABS}
          value={data.tab}
          listLabel="Các loại dữ liệu"
          onValueChange={(tab) => {
            setSearch({ tab });
          }}
        />
      }
    >
      {data.tab === 'competitors' ? <Competitors competitors={data.competitors} /> : null}
      {data.tab === 'prices' ? <CompetitorPrices containerRef={pageContainer} competitors={data.competitors} /> : null}
      {data.tab === 'campaigns' ? (
        <CompetitorCampaigns containerRef={pageContainer} competitors={data.competitors} />
      ) : null}
      {data.tab === 'trends' ? <Trends {...data} /> : null}
    </ListPage>
  );
};
