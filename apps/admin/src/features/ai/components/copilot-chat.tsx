import type { Message } from '@langchain/langgraph-sdk';
import { useStream } from '@langchain/langgraph-sdk/react';
import { Button, cn, EmptyState, IconButton, Icon, Textarea } from '@mu/ui';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { problemMessage } from '../../../lib/api/api-problem';
import { agentClient } from '../utils/agent-server';
import { COPILOT_GRAPH, type IToolReview, keepDraft, readDraft, type ToolDecision } from '../utils/copilot';
import { ToolReviewCard } from './tool-review-card';

const SUGGESTIONS = [
  'Doanh thu tháng này thế nào?',
  'Mô hình nào cần chú ý?',
  'Gợi ý một chương trình ưu đãi',
] as const;

/** Someone who scrolled up to read is not pulled down again. */
const NEAR_END_PX = 200;

const messageText = ({ content }: Message): string =>
  typeof content === 'string' ? content : content.map((part) => (part.type === 'text' ? part.text : '')).join('');

/** Models mark what matters with `**`. */
const Words = ({ text }: { readonly text: string }) =>
  text.split(/\*\*([^*\n]+)\*\*/).map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part));

const TOOL_LABELS: Readonly<Record<string, string>> = {
  find_dead_stock: 'Tìm hàng tồn lâu',
  get_stock: 'Xem tồn kho',
  get_kpis: 'Xem chỉ số kinh doanh',
  get_sales_summary: 'Xem tổng kết bán hàng',
  get_sku_performance: 'Xem kết quả bán hàng theo mã sản phẩm',
  get_goal_pacing: 'Xem tiến độ đạt mục tiêu',
  get_active_promotions: 'Xem khuyến mãi đang áp dụng',
  get_campaign_performance: 'Xem hiệu quả chiến dịch',
  get_market_trends: 'Xem xu hướng thị trường',
  get_upcoming_events: 'Xem sự kiện sắp tới',
  get_policy_limits: 'Xem giới hạn theo chính sách',
  list_marketing_assets: 'Xem tư liệu quảng cáo',
  check_copy: 'Kiểm tra nội dung quảng cáo',
  search_products: 'Tìm sản phẩm',
  get_product: 'Xem sản phẩm',
  list_product_filters: 'Xem danh mục sản phẩm',
  get_store_policies: 'Đọc chính sách cửa hàng',
  apply_discount: 'Giảm giá sản phẩm',
  switch_channel: 'Chuyển kênh bán',
  adjust_inventory: 'Đổi trạng thái kho',
  create_task: 'Giao việc cho nhân viên',
  update_sop_checklist: 'Cập nhật danh sách kiểm tra',
  create_campaign: 'Tạo chiến dịch',
  create_coupon: 'Tạo mã ưu đãi',
  end_promotion: 'Kết thúc khuyến mãi',
  create_post: 'Đăng bài Facebook',
  create_ad: 'Tạo quảng cáo',
  activate_ad: 'Bật quảng cáo',
  pause_ad: 'Tạm dừng quảng cáo',
  set_ad_budget: 'Đổi ngân sách quảng cáo',
  set_ad_optimization: 'Tối ưu quảng cáo theo đơn hàng',
  write_file: 'Lưu ghi nhớ',
  edit_file: 'Cập nhật ghi nhớ',
};

const toolLabel = (name: string): string => TOOL_LABELS[name] ?? name;

const toolNames = (message: Message): readonly string[] =>
  message.type === 'ai' ? (message.tool_calls ?? []).map(({ name }) => toolLabel(name)) : [];

const Bubble = ({ message }: { readonly message: Message }) => {
  const text = messageText(message);
  const tools = toolNames(message);
  const isMine = message.type === 'human';
  if ((!isMine && message.type !== 'ai') || (!text && tools.length === 0)) return null;
  return (
    <div
      className={cn(
        'max-w-[85%] rounded-card px-4 py-2.5 text-sm [overflow-wrap:anywhere]',
        isMine ? 'self-end bg-navy-900 text-white dark:bg-navy-800' : 'self-start bg-fill dark:bg-boxdark-2',
      )}
    >
      <span className="sr-only">{isMine ? 'Bạn: ' : 'Trợ lý: '}</span>
      {text ? (
        <span className="whitespace-pre-line">
          <Words text={text} />
        </span>
      ) : null}
      {tools.length > 0 ? (
        <span className="mt-1 block text-xs italic opacity-80">Đang dùng: {tools.join(', ')}</span>
      ) : null}
    </div>
  );
};

interface ICopilotChatProps {
  readonly chatId: string | null;
  readonly onStarted: (chatId: string) => void;
  /** The list of the chats has news. */
  readonly onFinished: () => void;
}

export const CopilotChat = ({ chatId, onStarted, onFinished }: ICopilotChatProps) => {
  const [draft, setDraft] = useState(readDraft);
  const [problem, setProblem] = useState<{ readonly chatId: string | null; readonly text: string }>();
  const [pendingReview, setPendingReview] = useState<{
    readonly chatId: string | null;
    readonly review: IToolReview;
  }>();
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const draftRef = useRef(draft);
  const unsent = useRef<string | null>(null);

  const write = (text: string): void => {
    draftRef.current = text;
    setDraft(text);
    keepDraft(text);
  };

  const { messages, interrupt, isLoading, isThreadLoading, submit, stop } = useStream<
    { messages: Message[] },
    { InterruptType: IToolReview }
  >({
    client: agentClient,
    assistantId: COPILOT_GRAPH,
    threadId: chatId,
    onThreadId: onStarted,
    onFinish: () => {
      unsent.current = null;
      setPendingReview(undefined);
      onFinished();
    },
    onError: (error) => {
      const failed = unsent.current;
      unsent.current = null;
      if (failed && draftRef.current === '') write(failed);
      setProblem({ chatId, text: problemMessage(error) });
    },
  });
  const review = interrupt?.value ?? (isLoading && pendingReview?.chatId === chatId ? pendingReview.review : undefined);
  const shownProblem = problem?.chatId === chatId ? problem.text : undefined;

  useEffect(() => {
    const element = log.current;
    if (element && element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_END_PX)
      element.scrollTop = element.scrollHeight;
  }, [messages, review]);

  const send = async (): Promise<void> => {
    const content = draft.trim();
    if (!content || isLoading || review) return;
    setProblem(undefined);
    unsent.current = content;
    write('');
    await submit({ messages: [{ type: 'human', content }] });
  };

  const decide = async (decisions: readonly ToolDecision[]): Promise<void> => {
    if (review) setPendingReview({ chatId, review });
    setProblem(undefined);
    await submit(undefined, { command: { resume: { decisions } } });
  };

  return (
    <div className="flex h-[calc(100dvh-14rem)] min-h-96 flex-col rounded-card border border-ivory-line bg-surface dark:border-strokedark dark:bg-boxdark">
      <div
        ref={log}
        role="log"
        aria-label="Cuộc trò chuyện"
        // The keyboard has to reach what is scrolled away.
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
      >
        {isThreadLoading ? (
          <p role="status" className="text-sm text-muted dark:text-bodydark">
            Đang tải cuộc trò chuyện…
          </p>
        ) : null}
        {messages.length === 0 && !isLoading && !isThreadLoading && !shownProblem ? (
          <EmptyState
            className="my-auto"
            iconName="spark"
            title="Hôm nay mình cùng làm gì?"
            description="Hỏi về doanh thu, tồn kho, ưu đãi hoặc thị trường. Nhờ trợ lý tạo mã giảm giá hay công việc vận hành. Mọi thay đổi đều cần bạn duyệt."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <Button
                    key={suggestion}
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      write(suggestion);
                      input.current?.focus();
                    }}
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
            }
          />
        ) : null}
        {messages.map((message, index) => (
          <Bubble key={message.id ?? index} message={message} />
        ))}
        {isLoading ? <p className="text-sm text-muted dark:text-bodydark">Trợ lý đang xử lý…</p> : null}
        {review ? (
          <ToolReviewCard
            key={messages.length}
            review={review}
            isBusy={isLoading}
            onDecide={(said) => void decide(said)}
          />
        ) : null}
        {shownProblem ? <Alert>{shownProblem}</Alert> : null}
      </div>
      <form
        className="flex items-end gap-2 border-t border-ivory-line p-3 dark:border-strokedark"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <Textarea
          ref={input}
          rows={1}
          aria-label="Câu hỏi hoặc công việc"
          placeholder={review ? 'Hãy duyệt hoặc từ chối ở trên trước.' : 'Nhập câu hỏi hoặc mô tả công việc…'}
          className="max-h-40 min-h-11 flex-1 resize-none [field-sizing:content]"
          disabled={review !== undefined}
          value={draft}
          onChange={(event) => {
            write(event.target.value);
          }}
          onKeyDown={(event) => {
            // Enter also ends a Vietnamese word that is still being composed.
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send();
          }}
        />
        {isLoading ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              unsent.current = null;
              setPendingReview(undefined);
              void stop();
            }}
          >
            Dừng
          </Button>
        ) : (
          <IconButton type="submit" aria-label="Gửi" disabled={!draft.trim() || review !== undefined}>
            <Icon name="arrow" size={18} />
          </IconButton>
        )}
      </form>
    </div>
  );
};
