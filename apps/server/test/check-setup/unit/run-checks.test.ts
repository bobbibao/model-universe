import { expect, it } from 'vitest';
import { empty, type ICheck, type IFinding, notice, ok } from '../../../src/check-setup/check.js';
import { runChecks } from '../../../src/check-setup/run-checks.js';
import { readSettings } from '#platform/config/read-settings.js';

const check = (title: string, run: () => Promise<IFinding>): ICheck => ({ title, advice: 'sửa đi.', run });
const reading = (variables: NodeJS.ProcessEnv = {}) => readSettings(variables);

it('writes one line for each check and goes on after one that fails or hangs', async () => {
  const lines: string[] = [];
  const isReady = await runChecks(
    [
      check('Một', () => Promise.resolve(ok('Tốt.'))),
      check('Hai', () => Promise.reject(new Error('outer', { cause: new Error('hỏng\n rồi') }))),
      check('Ba', () => new Promise(() => undefined)),
      check('Bốn', () => Promise.resolve(empty('Chưa dùng.'))),
      check('Năm', () => Promise.resolve(notice('Đang thử.', 'đổi đi.'))),
    ],
    reading(),
    (line) => lines.push(line),
    50,
  );
  expect(isReady).toBe(false);
  expect(lines).toEqual([
    'ĐẠT       Một: Tốt.',
    'LỖI       Hai: Không được: hỏng rồi. Cần làm: sửa đi.',
    'LỖI       Ba: Không được: không trả lời trong 0.05 giây. Cần làm: sửa đi.',
    'BỎ TRỐNG  Bốn: Chưa dùng.',
    'LƯU Ý     Năm: Đang thử. Cần làm: đổi đi.',
    expect.stringMatching(/^Tổng cộng: 1 đạt, 2 lỗi, 1 bỏ trống, 1 lưu ý\. Chưa mở shop được/) as string,
  ]);
});

it('is content when nothing is wrong', async () => {
  expect(await runChecks([check('Một', () => Promise.resolve(empty('Chưa dùng.')))], reading(), () => undefined)).toBe(
    true,
  );
});

it('hides every secret an answer repeats', async () => {
  const variables = {
    DATABASE_URL: 'postgres://mu:db-password@postgres:5432/shop',
    REDIS_URL: 'redis://:redis-password@redis:6379',
    TELEGRAM_BOT_TOKEN: '123:bot/token',
    R2_PUBLIC_ACCESS_KEY_ID: 'access-key-id',
    SMTP_PASS: 'mail-password',
  };
  const secrets = ['db-password', 'redis-password', '123:bot/token', '123%3Abot%2Ftoken', 'access-key-id'];
  const lines: string[] = [];
  const leak = check('Một', () => Promise.reject(new Error([...secrets, 'mail-password'].join(' '))));
  await runChecks([leak], reading(variables), (line) => lines.push(line));
  expect(lines[0]).toBe('LỖI       Một: Không được: *** *** *** *** *** ***. Cần làm: sửa đi.');
});
