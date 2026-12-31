import { Badge, Button, formatDateTime } from '@mu/ui';
import { CHANNELS, DELIVERY_STATUSES, isStuck, type MessageState } from '../utils/alert';

interface IMessageStatesProps {
  readonly messages: readonly MessageState[];
  /** The message that is being sent again. */
  readonly busyId: number | undefined;
  /** Disables retrying while another action on the page is running. */
  readonly isDisabled?: boolean;
  /** Left out for who may only read. */
  readonly onRetry: ((deliveryId: number) => void) | undefined;
}

/** Whether each message went out, and another try for one that did not. */
export const MessageStates = ({ messages, busyId, isDisabled = false, onRetry }: IMessageStatesProps) => (
  <ul className="flex flex-col gap-1.5 text-sm">
    {messages.map((message) => {
      const state = DELIVERY_STATUSES.find(({ value }) => value === message.status);
      return (
        <li key={message.id} className="flex flex-wrap items-center gap-2">
          <span>{CHANNELS[message.channel]}</span>
          <Badge tone={state?.tone ?? 'neutral'}>{state?.label ?? message.status}</Badge>
          {message.sentAt ? (
            <span className="text-xs text-muted dark:text-bodydark">{formatDateTime(message.sentAt)}</span>
          ) : null}
          {onRetry && isStuck(message) ? (
            <Button
              variant="ghost"
              size="sm"
              isLoading={busyId === message.id}
              disabled={isDisabled || busyId !== undefined}
              onClick={() => {
                onRetry(message.id);
              }}
            >
              Gửi lại
            </Button>
          ) : null}
          {message.lastError && message.status !== 'sent' ? (
            <span className="w-full text-xs break-words text-muted dark:text-bodydark">{message.lastError}</span>
          ) : null}
        </li>
      );
    })}
  </ul>
);
