import { type FindingState, type ICheck, type IFinding, wrong } from './check.js';
import type { ISettingsReading } from '#platform/config/read-settings.js';

const TIMEOUT_MS = 10_000;
const LABELS: Readonly<Record<FindingState, string>> = {
  ok: 'ĐẠT',
  wrong: 'LỖI',
  empty: 'BỎ TRỐNG',
  notice: 'LƯU Ý',
};
const LABEL_WIDTH = 9;

/** The first cause says what happened; the errors around it are for customers. */
const explain = (error: unknown): string => {
  if (!(error instanceof Error)) return 'không rõ lý do';
  if (error.cause instanceof Error) return explain(error.cause);
  return error.message || ('code' in error ? String(error.code) : error.name);
};

const withTimeout = async (finding: Promise<IFinding>, timeoutMs: number): Promise<IFinding> => {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`không trả lời trong ${timeoutMs / 1000} giây`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([finding, late]);
  } finally {
    clearTimeout(timer);
  }
};

const find = async (check: ICheck, reading: ISettingsReading, timeoutMs: number): Promise<IFinding> => {
  try {
    return await withTimeout(check.run(reading), timeoutMs);
  } catch (error) {
    return wrong(`Không được: ${explain(error)}.`, check.advice);
  }
};

/** Checks do not print secrets, but an outside system may repeat one in its answer. */
const hide = (text: string, secrets: readonly string[]): string =>
  secrets
    .flatMap((secret) => [secret, encodeURIComponent(secret)])
    .toSorted((a, b) => b.length - a.length)
    .reduce((shown, secret) => shown.replaceAll(secret, '***'), text);

/** Writes one line for each check, in their order, and answers whether nothing is wrong. */
export const runChecks = async (
  checks: readonly ICheck[],
  reading: ISettingsReading,
  write: (line: string) => void,
  timeoutMs = TIMEOUT_MS,
): Promise<boolean> => {
  const findings = checks.map((check) => ({ title: check.title, finding: find(check, reading, timeoutMs) }));
  const counts: Record<FindingState, number> = { ok: 0, wrong: 0, empty: 0, notice: 0 };
  for (const { title, finding } of findings) {
    const { state, message } = await finding;
    counts[state] += 1;
    const line = `${LABELS[state].padEnd(LABEL_WIDTH)} ${title}: ${message}`;
    write(hide(line.replaceAll(/\s*\n\s*/g, ' '), reading.secrets));
  }
  write(
    `Tổng cộng: ${counts.ok} đạt, ${counts.wrong} lỗi, ${counts.empty} bỏ trống, ${counts.notice} lưu ý. ` +
      (counts.wrong === 0
        ? 'Không có lỗi; đọc lại các mục bỏ trống và lưu ý trước khi mở shop.'
        : 'Chưa mở shop được: sửa các dòng LỖI rồi chạy lại lệnh này.'),
  );
  return counts.wrong === 0;
};
