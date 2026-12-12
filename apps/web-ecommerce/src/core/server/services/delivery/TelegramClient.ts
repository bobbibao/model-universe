import fs from 'fs';
import path from 'path';

// Staff alerts in Telegram groups through the shop's bot (owner requests 2026-12-02 and 2026-12-12). The bot token lives
// only in the web's environment (TELEGRAM_BOT_TOKEN, .env.production.local), never in the repository or a log.
//
// Alerts are sorted into topics, each of which can have its own group. A group subscribes to a topic by writing
// `/ketnoi <topic command>` (e.g. `/ketnoi vanchuyen`) after the bot was added; `/ketnoi` alone lists the topics. A
// topic without its own group goes to the main group: TELEGRAM_CHAT_ID, else the orders group, else the first group
// that ever wrote to the bot (the original self-linking). TELEGRAM_CHAT_<TOPIC> pins a topic's group by hand.
// Without a token or any group, Telegram is off and alerts stay in the admin (they always are).

export type TelegramTopic = 'orders' | 'shipping' | 'payments' | 'requests' | 'system';

export const TELEGRAM_TOPICS: Record<TelegramTopic, { command: string; label: string; covers: string }> = {
  orders: {
    command: 'donhang',
    label: 'Đơn hàng',
    covers: 'đơn mới, đơn chờ xác nhận quá lâu, khách yêu cầu huỷ đơn',
  },
  shipping: {
    command: 'vanchuyen',
    label: 'Vận chuyển',
    covers: 'tạo vận đơn, lỗi tạo vận đơn, giao không thành công, kiện lệch cân, khách đổi lịch giao dịch trực tiếp',
  },
  payments: {
    command: 'thanhtoan',
    label: 'Thanh toán và hoàn tiền',
    covers: 'khách đặt cọc, thanh toán cần kiểm tra, đơn huỷ cần hoàn tiền, lệnh hoàn tiền thất bại hoặc cần duyệt',
  },
  requests: {
    command: 'yeucau',
    label: 'Yêu cầu của khách',
    covers: 'tin nhắn liên hệ, thu cũ và đổi máy, cầm đồ, ký gửi, đổi trả, đánh giá sản phẩm, giữ hàng',
  },
  system: {
    command: 'hethong',
    label: 'Hệ thống',
    covers: 'đối soát khuyến mãi, agent và marketing',
  },
};
const TOPICS = Object.keys(TELEGRAM_TOPICS) as TelegramTopic[];

const env = (name: string) => process.env[name]?.trim() ?? '';

interface LinkState {
  chatId?: string; // the first group (original self-linking): the main group when no orders group is set
  chats?: Partial<Record<TelegramTopic, { chatId: string; title: string; linkedAt: string }>>;
  updateOffset?: number;
}

// The linked groups, kept in private storage (never served).
const linkFile = () =>
  path.join(
    path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), '.private-uploads')),
    'telegram.json',
  );
let cache: { file: string; state: LinkState } | undefined;
const readState = (): LinkState => {
  const file = linkFile();
  if (cache?.file !== file) {
    let state: LinkState = {};
    try {
      state = JSON.parse(fs.readFileSync(file, 'utf8')) as LinkState;
    } catch {
      state = {};
    }
    cache = { file, state };
  }
  return cache.state;
};
const writeState = (state: LinkState) => {
  const file = linkFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
  cache = { file, state };
};

const mainChat = () => env('TELEGRAM_CHAT_ID') || readState().chats?.orders?.chatId || readState().chatId || '';

// The group that receives a topic's alerts ('' when Telegram has nowhere to send them).
export const telegramChatId = (topic: TelegramTopic = 'orders') =>
  env(`TELEGRAM_CHAT_${topic.toUpperCase()}`) || readState().chats?.[topic]?.chatId || mainChat();
export const telegramConfigured = (topic: TelegramTopic = 'orders') =>
  !!env('TELEGRAM_BOT_TOKEN') && !!telegramChatId(topic);

type Chat = { id: number; type: string; title?: string };
type Update = {
  update_id: number;
  message?: { chat?: Chat; text?: string };
  my_chat_member?: { chat?: Chat };
};
const isGroup = (chat?: Chat): chat is Chat => !!chat && (chat.type === 'group' || chat.type === 'supergroup');

const topicList = () =>
  TOPICS.map((topic) => `/ketnoi ${TELEGRAM_TOPICS[topic].command}: ${TELEGRAM_TOPICS[topic].covers}`);

// Reads the bot's new messages once (the background job runs it every minute): a group that writes `/ketnoi <topic>`
// receives that topic from then on; `/ketnoi` alone gets the list. Until any group is known, the first group that
// writes anything becomes the main group, as before. Returns the topics linked in this run.
export const syncTelegramGroups = async (fetcher: typeof fetch = fetch): Promise<string[]> => {
  if (!env('TELEGRAM_BOT_TOKEN')) return [];
  const linked: string[] = [];
  try {
    const state = { ...readState(), chats: { ...readState().chats } };
    const offset = state.updateOffset ? `&offset=${state.updateOffset}` : '';
    const response = await fetcher(
      `https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/getUpdates?timeout=0${offset}&allowed_updates=${encodeURIComponent('["message","my_chat_member"]')}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    const body = (await response.json().catch(() => ({}))) as { ok?: boolean; result?: Update[] };
    const updates = body.result ?? [];
    if (!updates.length) return [];
    const replies: { chatId: string; title: string; lines: string[] }[] = [];
    for (const update of updates) {
      const chat = update.message?.chat ?? update.my_chat_member?.chat;
      if (!isGroup(chat)) continue;
      const chatId = String(chat.id);
      const command = /^\/ketnoi(?:@\w+)?(?:\s+(\S+))?/i.exec(update.message?.text?.trim() ?? '');
      if (command) {
        const topic = TOPICS.find((key) => TELEGRAM_TOPICS[key].command === command[1]?.toLowerCase());
        if (!topic) {
          replies.push({ chatId, title: 'Chọn loại thông báo cho nhóm này', lines: topicList() });
          continue;
        }
        state.chats[topic] = { chatId, title: chat.title ?? '', linkedAt: new Date().toISOString() };
        linked.push(topic);
        replies.push({
          chatId,
          title: `Đã kết nối thông báo ${TELEGRAM_TOPICS[topic].label.toLowerCase()}`,
          lines: [`Nhóm này sẽ nhận: ${TELEGRAM_TOPICS[topic].covers}.`],
        });
        continue;
      }
      if (!env('TELEGRAM_CHAT_ID') && !state.chatId && !Object.keys(state.chats).length) {
        state.chatId = chatId;
        linked.push('main');
        replies.push({
          chatId,
          title: 'Đã kết nối thông báo của shop',
          lines: [
            'Nhóm này nhận mọi thông báo cho đến khi từng loại có nhóm riêng. Tạo nhóm riêng, thêm bot rồi gõ:',
            ...topicList(),
          ],
        });
      }
    }
    state.updateOffset = Math.max(...updates.map((update) => update.update_id)) + 1;
    writeState(state);
    for (const reply of replies) await sendTelegram(telegramPayload(reply.chatId, reply.title, reply.lines), fetcher);
  } catch {
    return linked;
  }
  return linked;
};

export type TelegramResult = {
  status: 'sent' | 'skipped' | 'failed';
  providerMessageId?: string | null;
  error?: string;
};

const escapeHtml = (text: string) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

// The message as Telegram shows it: the title in bold, then the lines; the link as a button when it is public
// (Telegram refuses buttons to localhost), else as a line.
export const telegramPayload = (
  chatId: string,
  title: string,
  lines: string[],
  link?: { text: string; url: string },
) => {
  const button = link && /^https:\/\//.test(link.url);
  const text = [`<b>${escapeHtml(title)}</b>`, ...lines.map(escapeHtml), ...(link && !button ? [link.url] : [])]
    .join('\n')
    .slice(0, 4000);
  return {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(button ? { reply_markup: { inline_keyboard: [[{ text: link.text, url: link.url }]] } } : {}),
  };
};

// Bot API sendMessage to the chat named in the payload. A refusal is reported, not thrown.
export const sendTelegram = async (
  payload: Record<string, unknown>,
  fetcher: typeof fetch = fetch,
): Promise<TelegramResult> => {
  if (!env('TELEGRAM_BOT_TOKEN') || !payload.chat_id)
    return { status: 'skipped', error: 'Telegram is not configured: kept as an admin alert' };
  try {
    const response = await fetcher(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };
    if (!response.ok || !body.ok)
      return { status: 'failed', error: `Telegram ${response.status} ${body.description ?? ''}`.trim().slice(0, 500) };
    return { status: 'sent', providerMessageId: body.result?.message_id ? String(body.result.message_id) : null };
  } catch (error) {
    // Never echo the request (its URL carries the token).
    return {
      status: 'failed',
      error: (error as Error).name === 'TimeoutError' ? 'Telegram timed out' : 'Telegram unreachable',
    };
  }
};
