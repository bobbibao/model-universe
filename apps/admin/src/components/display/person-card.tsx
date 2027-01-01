import { Avatar, FormPageSection, Icon, type IconName } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CopyButton } from '../feedback/copy-button';

interface IContactLineProps {
  readonly iconName: IconName;
  /** What is copied, such as "số điện thoại". */
  readonly name: string;
  readonly text: string;
  readonly href?: string;
}

const ContactLine = ({ iconName, name, text, href }: IContactLineProps) => (
  <div className="flex min-h-13 items-center gap-3 rounded-2xl bg-mist-veil py-1 pr-2 pl-4 text-sm">
    <Icon name={iconName} size={18} className="shrink-0 text-mist-steel" />
    {href ? (
      <a
        href={href}
        className="inline-flex min-h-11 min-w-0 grow items-center font-medium wrap-anywhere tabular-nums hover:underline"
      >
        {text}
      </a>
    ) : (
      <p className="min-w-0 grow py-1.5 font-medium wrap-anywhere">{text}</p>
    )}
    <CopyButton name={name} text={text} />
  </div>
);

interface IPersonCardProps {
  readonly title?: string;
  readonly name: string;
  /** The page of this person, for who may open it. */
  readonly to?: string | undefined;
  readonly role: string;
  readonly phone?: string | null | undefined;
  readonly email?: string | null | undefined;
  readonly address?: string | null | undefined;
  /** What the customer wrote. */
  readonly message?: string | null | undefined;
  readonly messageLabel?: string;
  readonly children?: ReactNode;
}

/** Who a record is about, and how to reach them: the same card beside every record. */
export const PersonCard = ({
  title = 'Khách hàng',
  name,
  to,
  role,
  phone,
  email,
  address,
  message,
  messageLabel = 'Lời nhắn của khách',
  children,
}: IPersonCardProps) => (
  <FormPageSection title={title}>
    <div className="flex items-center gap-4">
      <Avatar size="lg" tone="mist" name={name} aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">
          {to ? (
            <Link to={to} className="hover:underline">
              {name}
            </Link>
          ) : (
            name
          )}
        </p>
        <p className="text-sm text-mist-muted">{role}</p>
      </div>
    </div>
    {phone || email || address ? (
      <div className="space-y-2">
        {phone ? <ContactLine iconName="phone" name="số điện thoại" text={phone} href={`tel:${phone}`} /> : null}
        {email ? <ContactLine iconName="mail" name="email" text={email} href={`mailto:${email}`} /> : null}
        {address ? <ContactLine iconName="pin" name="địa chỉ" text={address} /> : null}
      </div>
    ) : null}
    {message ? (
      <div className="flex gap-3 rounded-2xl bg-mist-deep/60 px-4 py-3 text-sm">
        <Icon name="chat" size={18} className="mt-0.5 shrink-0 text-mist-steel" />
        <div className="min-w-0">
          <p className="text-mist-muted">{messageLabel}</p>
          <p className="mt-0.5 font-medium wrap-anywhere whitespace-pre-line">{message}</p>
        </div>
      </div>
    ) : null}
    {children}
  </FormPageSection>
);
