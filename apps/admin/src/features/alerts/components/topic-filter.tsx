import { cn } from '@mu/ui';
import { type AlertTopic, TOPICS } from '../utils/alert';

interface ITopicFilterProps {
  /** `undefined`: every topic. */
  readonly topic: AlertTopic | undefined;
  /** How many of each topic wait. */
  readonly openCounts: Readonly<Record<string, number>>;
  /** Only the main admin is told about the shop's own machinery. */
  readonly hasSystem: boolean;
  readonly onChange: (topic: AlertTopic | undefined) => void;
}

interface ITopicButtonProps {
  readonly label: string;
  readonly count: number;
  readonly isPressed: boolean;
  readonly onPress: () => void;
}

const TopicButton = ({ label, count, isPressed, onPress }: ITopicButtonProps) => (
  <button
    type="button"
    aria-pressed={isPressed}
    onClick={onPress}
    className={cn(
      'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink',
      isPressed ? 'bg-night text-night-ink' : 'bg-mist-deep text-mist-ink hover:bg-mist-line',
    )}
  >
    {label}
    {count > 0 ? (
      <span
        className={cn(
          'min-w-5 rounded-full px-1.5 py-0.5 text-center text-xs leading-none font-semibold tabular-nums',
          isPressed ? 'bg-gold text-night' : 'bg-danger text-white',
        )}
      >
        {count}
        <span className="sr-only"> cần xử lý</span>
      </span>
    ) : null}
  </button>
);

/** What the alerts are about, and where work waits. */
export const TopicFilter = ({ topic, openCounts, hasSystem, onChange }: ITopicFilterProps) => (
  <div role="group" aria-label="Chủ đề" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1">
    <TopicButton
      label="Tất cả"
      count={Object.values(openCounts).reduce((sum, count) => sum + count, 0)}
      isPressed={topic === undefined}
      onPress={() => {
        onChange(undefined);
      }}
    />
    {TOPICS.filter(({ value }) => hasSystem || value !== 'system').map(({ value, label }) => (
      <TopicButton
        key={value}
        label={label}
        count={openCounts[value] ?? 0}
        isPressed={topic === value}
        onPress={() => {
          onChange(value);
        }}
      />
    ))}
  </div>
);
