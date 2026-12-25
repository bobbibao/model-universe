import { CHAT_OF_TOPIC } from '../../modules/operations/notifications/application/services/telegram-groups.service.js';
import { TelegramNotifier } from '../../modules/operations/notifications/infrastructure/telegram/telegram.notifier.js';
import { checkOf, empty, ok, wrong } from '../check.js';
import { configOf } from '../config-of.js';

const CHAT_SETTINGS = ['TELEGRAM_CHAT_ID', ...Object.values(CHAT_OF_TOPIC)] as const;

export const telegramBotCheck = checkOf({
  title: 'Bot Telegram',
  advice: 'chép lại token từ @BotFather vào TELEGRAM_BOT_TOKEN.',
  needs: ['TELEGRAM_BOT_TOKEN'],
  whenEmpty: () => empty('Nhân viên không nhận được thông báo nào qua Telegram.'),
  run: async (given) => ok(`Token đúng, bot là @${await new TelegramNotifier(configOf(given)).findBotName()}.`),
});

export const telegramGroupsCheck = checkOf({
  title: 'Nhóm Telegram',
  advice: 'thêm bot vào nhóm rồi chép lại số của nhóm, hoặc để trống và gõ /ketnoi trong nhóm.',
  needs: ['TELEGRAM_BOT_TOKEN'],
  whenEmpty: () => empty('Chưa có bot nên chưa dùng nhóm.'),
  run: async (given) => {
    const notifier = new TelegramNotifier(configOf(given));
    const groups = CHAT_SETTINGS.flatMap((name) => (given[name] ? [{ name, chatId: given[name] }] : []));
    if (groups.length === 0)
      return empty('Chưa điền nhóm nào. Thêm bot vào nhóm rồi gõ /ketnoi trong nhóm để kết nối.');
    const answers = await Promise.allSettled(groups.map(({ chatId }) => notifier.findChatTitle(chatId)));
    const refused = answers.flatMap((answer, index) =>
      answer.status === 'rejected' ? [`${groups[index]?.name} (${(answer.reason as Error).message})`] : [],
    );
    return refused.length === 0
      ? ok(`Bot vào được cả ${groups.length} nhóm đã điền; chưa gửi tin nào.`)
      : wrong(
          `Bot không vào được: ${refused.join(', ')}.`,
          'thêm bot vào nhóm rồi chép lại số của nhóm (thường bắt đầu bằng -100).',
        );
  },
});
