import fs from 'fs';
import path from 'path';

// Order alerts to the staff's Telegram group (owner request 2026-12-02) through the shop's bot. The bot token lives only
// in the web's environment (TELEGRAM_BOT_TOKEN, .env.production.local), never in the repository or a log. The group is
// TELEGRAM_CHAT_ID, or the group the bot linked itself to: until one is known, the background job reads the bot's
// updates and adopts the first group where someone writes, then says so in that group (`linkTelegramGroup`). Without a
// token or a group, Telegram is off and alerts stay in the admin (they always are).

const env = (name: string) => process.env[name]?.trim() ?? '';

// The linked group, kept in private storage (never served).
const linkFile = () =>
  path.join(
    path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), '.private-uploads')),
    'telegram.json',
  );
let linked: string | null | undefined;
const linkedChat = () => {
  if (linked === undefined) {
    try {
      linked = (JSON.parse(fs.readFileSync(linkFile(), 'utf8')) as { chatId?: string }).chatId || null;
    } catch {
      linked = null;
    }
  }
  return linked;
};

export const telegramChatId = () => env('TELEGRAM_CHAT_ID') || linkedChat() || '';
export const telegramConfigured = () => !!env('TELEGRAM_BOT_TOKEN') && !!telegramChatId();

// Links the bot to the staff's group once: the first group or supergroup that writes to the bot (or adds it) is kept.
// Runs from the background job only while no group is known; a no-op otherwise.
export const linkTelegramGroup = async (fetcher: typeof fetch = fetch): Promise<string | null> => {
  if (!env('TELEGRAM_BOT_TOKEN') || telegramChatId()) return null;
  try {
    const response = await fetcher(
      `https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/getUpdates?timeout=0&allowed_updates=${encodeURIComponent('["message","my_chat_member"]')}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    const body = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: {
        message?: { chat?: { id: number; type: string; title?: string } };
        my_chat_member?: { chat?: { id: number; type: string; title?: string } };
      }[];
    };
    const chat = (body.result ?? [])
      .map((update) => update.message?.chat ?? update.my_chat_member?.chat)
      .find((candidate) => candidate && (candidate.type === 'group' || candidate.type === 'supergroup'));
    if (!chat) return null;
    fs.mkdirSync(path.dirname(linkFile()), { recursive: true });
    fs.writeFileSync(
      linkFile(),
      JSON.stringify({ chatId: String(chat.id), title: chat.title ?? '', linkedAt: new Date().toISOString() }),
    );
    linked = String(chat.id);
    await sendTelegram(
      telegramPayload(linked, 'Đã kết nối thông báo đơn hàng', [
        'Nhóm này sẽ nhận: đơn mới, đơn chờ xác nhận quá lâu và yêu cầu huỷ đơn, kèm nút mở đơn trong trang quản trị.',
      ]),
      fetcher,
    );
    return linked;
  } catch {
    return null;
  }
};

export type TelegramResult = {
  status: 'sent' | 'skipped' | 'failed';
  providerMessageId?: string | null;
  error?: string;
};

const escapeHtml = (text: string) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

// The message as Telegram shows it: the title in bold, then the lines; the order link as a button when the link is
// public (Telegram refuses buttons to localhost), else as a line.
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

// Bot API sendMessage. A refusal is reported, not thrown; a flood limit (429) asks to be retried later.
export const sendTelegram = async (
  payload: Record<string, unknown>,
  fetcher: typeof fetch = fetch,
): Promise<TelegramResult> => {
  if (!telegramConfigured()) return { status: 'skipped', error: 'Telegram is not configured: kept as an admin alert' };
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
