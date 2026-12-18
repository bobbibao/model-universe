import fs from 'fs';
import path from 'path';
import { toVietnamese } from '../../src/shared/server/utils/MessagesVi';

// Every English message a service or controller raises reaches people translated (text for people is Vietnamese).
const SOURCE = path.join(__dirname, '../../src');
const RAISED = /HttpError\.\w+\(\s*(['"`])((?:\\.|(?!\1).)*?)\1/gs;
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return /\.ts$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [full] : [];
  });

const raisedMessages = () => {
  const messages = new Map<string, string>();
  for (const file of files(SOURCE)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(RAISED)) {
      let message = match[2].replace(/\\'/g, "'");
      if (match[1] === '`') {
        // A nested template cannot be read this way; such messages are checked by name below.
        if (/\$\{[^}]*$/.test(message)) continue;
        message = message.replace(/\$\{[^}]*\}/g, '7');
      }
      if (!/^[A-Z][a-z ]/.test(message) || VIETNAMESE.test(message)) continue;
      const line = text.slice(0, match.index).split('\n').length;
      if (!messages.has(message)) messages.set(message, `${path.relative(SOURCE, file)}:${line}`);
    }
  }
  return messages;
};

describe('Vietnamese for raised error messages', () => {
  it('has a Vietnamese text for every English message raised in the code', () => {
    const messages = raisedMessages();
    expect(messages.size).toBeGreaterThan(300);
    const untranslated = [...messages].filter(([message]) => toVietnamese(message) === message);
    expect(untranslated.map(([message, where]) => `${where} ${message}`)).toEqual([]);
  });

  it('translates the stock messages that carry a value', () => {
    expect(toVietnamese('Available stock of DEMO-01 changed. Reload before recording an inventory correction.')).toBe(
      'Tồn kho của DEMO-01 vừa thay đổi. Hãy tải lại trước khi ghi điều chỉnh.',
    );
    expect(toVietnamese('Enter the counted quantity as a whole number from 0 to 100000.')).toBe(
      'Nhập số lượng đếm được là số nguyên từ 0 đến 100000.',
    );
    expect(toVietnamese('Invalid request key.')).toBe('Mã yêu cầu không hợp lệ. Hãy tải lại trang và thử lại.');
  });
});
