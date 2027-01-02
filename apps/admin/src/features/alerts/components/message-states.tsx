import { Badge, Button, cn, Icon, type IconName } from '@mu/ui';
import { CHANNELS, DELIVERY_STATUSES, isStuck, type MessageState } from '../utils/alert';
import { problemText, recipientText, sentTimeText } from '../utils/message';

interface IRetryProps {
  /** The message that is being sent again. */
  readonly busyId: number | undefined;
  /** Disables retrying while another action on the page is running. */
  readonly isDisabled?: boolean;
  /** Left out for who may only read. */
  readonly onRetry: ((deliveryId: number) => void) | undefined;
}

interface IMessageStateProps extends IRetryProps {
  readonly message: MessageState;
  /** When the notice it belongs to was written. */
  readonly noticeAt?: string | undefined;
}

const ICONS: Readonly<Record<MessageState['channel'], IconName>> = { email: 'mail', telegram: 'send', push: 'bell' };

/** Whether a message went out, and another try for one that did not. */
export const SentState = ({ message, noticeAt, busyId, isDisabled = false, onRetry }: IMessageStateProps) => {
  const { id, status, sentAt } = message;
  const state = DELIVERY_STATUSES.find(({ value }) => value === status);
  if (status === 'sent')
    return (
      <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-mist-muted tabular-nums">
        <Icon name="check" size={14} strokeWidth={2.25} className="text-success" />
        {['Đã gửi', sentAt && sentTimeText(sentAt, noticeAt)].filter(Boolean).join(' ')}
      </span>
    );
  return (
    <span className="inline-flex items-center gap-2">
      <Badge tone={state?.tone ?? 'neutral'}>{state?.label ?? status}</Badge>
      {onRetry && isStuck(message) ? (
        <Button
          variant="secondary"
          size="sm"
          isLoading={busyId === id}
          disabled={isDisabled || busyId !== undefined}
          onClick={() => {
            onRetry(id);
          }}
        >
          Gửi lại
        </Button>
      ) : null}
    </span>
  );
};

interface IMessageStatesProps extends IRetryProps {
  readonly messages: readonly MessageState[];
  readonly noticeAt: string;
  /** Side by side without a box, for a list of many notices. */
  readonly isCompact?: boolean;
  readonly className?: string;
}

/** Each address, group or browser a notice went to, and whether it got there. */
export const MessageStates = ({ messages, isCompact = false, className, ...rest }: IMessageStatesProps) =>
  messages.length === 0 ? null : (
    <ul
      aria-label="Nơi nhận"
      className={cn(
        isCompact
          ? 'flex flex-wrap gap-x-5 gap-y-1 text-xs text-mist-muted'
          : 'divide-y divide-mist-line rounded-2xl bg-mist-veil px-3.5 text-sm',
        className,
      )}
    >
      {messages.map((message) => (
        <li
          key={message.id}
          className={cn('flex flex-wrap items-center gap-y-1', isCompact ? 'gap-x-1.5' : 'gap-x-2.5 py-2')}
        >
          <Icon name={ICONS[message.channel]} size={16} label={CHANNELS[message.channel]} className="text-mist-muted" />
          <span className={cn('wrap-anywhere', !isCompact && 'min-w-32 flex-1')}>{recipientText(message)}</span>
          <SentState message={message} {...rest} />
          {message.lastError && message.status !== 'sent' ? (
            <span className={cn('text-xs wrap-anywhere text-mist-muted', !isCompact && 'w-full pl-6.5')}>
              {problemText(message.lastError)}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
