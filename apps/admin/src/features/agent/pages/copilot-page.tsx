import { Button, cn, formatDateTime, ListPage } from '@mu/ui';
import { Link, useLoaderData, useRevalidator, useSearchParams } from 'react-router';
import { SelectField } from '../../../components/forms/fields';
import { type IChat, loadChats } from '../utils/copilot';
import { CopilotChat } from '../components/copilot-chat';

export const loader = loadChats;

const chatLabel = ({ isBriefing, isWaiting, updatedAt }: IChat): string =>
  `${isBriefing ? 'Bản tin hằng ngày' : 'Trò chuyện'} · ${formatDateTime(updatedAt)}${isWaiting ? ' · Chờ duyệt' : ''}`;

const PATH = '/agent/copilot';
const chatPath = (id: string): string => `${PATH}?chat=${encodeURIComponent(id)}`;

export const Page = () => {
  const chats = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const chatId = search.get('chat');
  const open = (id: string): void => {
    setSearch(id ? { chat: id } : {});
  };

  return (
    <ListPage
      title="Trợ lý AI"
      actions={
        <Button asChild variant="secondary">
          <Link to={PATH}>Cuộc trò chuyện mới</Link>
        </Button>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <SelectField
          className="lg:hidden"
          label="Lịch sử trò chuyện"
          emptyLabel="Cuộc trò chuyện mới"
          value={chatId ?? ''}
          options={chats.map((chat) => ({ value: chat.id, label: chatLabel(chat) }))}
          onValueChange={open}
        />
        <nav aria-label="Lịch sử trò chuyện" className="max-h-[calc(100dvh-14rem)] overflow-y-auto max-lg:hidden">
          {chats.length === 0 ? (
            <p className="text-sm text-muted dark:text-bodydark">Các cuộc trò chuyện sẽ xuất hiện tại đây.</p>
          ) : null}
          <ul className="flex flex-col gap-1 text-sm">
            {chats.map((chat) => (
              <li key={chat.id}>
                <Link
                  to={chatPath(chat.id)}
                  aria-current={chat.id === chatId ? 'page' : undefined}
                  className={cn(
                    'block rounded-control px-3 py-2 hover:bg-fill dark:hover:bg-boxdark-2',
                    chat.id === chatId && 'bg-fill font-medium dark:bg-boxdark-2',
                  )}
                >
                  {chatLabel(chat)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <CopilotChat chatId={chatId} onStarted={open} onFinished={() => void revalidate()} />
      </div>
    </ListPage>
  );
};
