import { NoticeList } from '@/features/notices/components/notice-list';
import { NoticePreferences } from '@/features/notices/components/notice-preferences';
import { RestockList } from '@/features/saved/components/restock-list';

/** The notices as a section of the account. */
export const NoticesPanel = () => (
  <NoticeList
    embedded
    aside={
      <>
        <RestockList />
        <NoticePreferences />
      </>
    }
  />
);
