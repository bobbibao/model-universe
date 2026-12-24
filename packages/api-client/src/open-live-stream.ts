interface ILiveStreamOptions<TNews extends { readonly latestId: number }> {
  /** An address that sends server-sent events, such as `/api/v1/notifications/stream`. */
  readonly url: string;
  readonly onNews: (news: TNews) => void;
}

const FIRST_WAIT_MS = 5000;
const LONGEST_WAIT_MS = 5 * 60_000;

/**
 * Listens until the returned function is called, and never misses news in between. A browser comes back by itself after
 * a lost connection, but gives up once the server refuses, as during an update of the shop; this tries again later.
 */
export const openLiveStream = <TNews extends { readonly latestId: number }>({
  url,
  onNews,
}: ILiveStreamOptions<TNews>): (() => void) => {
  let source: EventSource;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let after: number | undefined;
  let refusals = 0;

  const open = (): void => {
    const current = new EventSource(after === undefined ? url : `${url}?after=${String(after)}`);
    current.onmessage = ({ data }: MessageEvent<string>) => {
      const news = JSON.parse(data) as TNews;
      refusals = 0;
      after = news.latestId;
      onNews(news);
    };
    current.onerror = () => {
      if (current.readyState !== EventSource.CLOSED) return;
      timer = setTimeout(open, Math.min(FIRST_WAIT_MS * 2 ** refusals, LONGEST_WAIT_MS));
      refusals += 1;
    };
    source = current;
  };

  open();
  return () => {
    clearTimeout(timer);
    source.close();
  };
};
