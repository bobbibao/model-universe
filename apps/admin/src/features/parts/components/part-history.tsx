import { formatDateTime } from '@mu/ui';
import type { PartCategory, PartCondition, PartHistory as HistoryEntry } from '../utils/part';
import { changeTexts } from '../utils/part-changes';

const ACTIONS: Readonly<Record<string, string>> = { 'parts.add': 'Tạo đồ lẻ', 'parts.edit': 'Sửa' };

interface IPartHistoryProps {
  readonly entries: readonly HistoryEntry[];
  readonly categories: readonly PartCategory[];
  readonly conditions: readonly PartCondition[];
}

export const PartHistory = ({ entries, categories, conditions }: IPartHistoryProps) =>
  entries.length === 0 ? (
    <p className="text-sm text-muted dark:text-bodydark">Chưa có thay đổi nào.</p>
  ) : (
    <ul className="flex flex-col divide-y divide-ivory-line text-sm dark:divide-strokedark">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-col gap-1 py-3">
          <strong>
            {ACTIONS[entry.action] ?? entry.action} · {entry.actorName ?? 'Không rõ'} ·{' '}
            {formatDateTime(entry.createdAt)}
          </strong>
          {changeTexts(entry.changes, categories, conditions).map((text) => (
            <span key={text}>{text}</span>
          ))}
        </li>
      ))}
    </ul>
  );
