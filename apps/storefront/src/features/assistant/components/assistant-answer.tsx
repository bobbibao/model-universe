import { safeReturnPath, withoutLocale } from '@/features/session/utils/return-path';
import { Link } from '@/i18n/navigation';

const MARKUP = /(\[[^\]]+\]\([^\s)]+\)|\*\*[^*]+\*\*)/;
const LINK = /^\[([^\]]+)\]\(([^)]+)\)$/;
const BOLD = /^\*\*([^*]+)\*\*$/;
const HEADING = /^#{1,4}\s/;
/** At the start of a line. Models write either. */
const BULLET = /^\s*[*-]\s+/;

const Part = ({ text }: { readonly text: string }) => {
  const [, label, address] = LINK.exec(text) ?? [];
  if (label !== undefined) {
    // The words are the model's: they lead to pages of this shop only.
    const path = safeReturnPath(address);
    return path === undefined ? <span>{label}</span> : <Link href={withoutLocale(path)}>{label}</Link>;
  }
  const bold = BOLD.exec(text)?.[1];
  return bold === undefined ? <span>{text.replace(HEADING, '')}</span> : <strong>{bold}</strong>;
};

/** The few marks the assistant writes with. Anything else, HTML too, stays the text it is. */
export const AssistantAnswer = ({ text }: { readonly text: string }) => (
  <div className="agent-answer">
    {text.split('\n').map((line, index) => (
      <p key={index}>
        {line
          .replace(BULLET, '• ')
          .split(MARKUP)
          .map((part, at) => (
            <Part key={at} text={part} />
          ))}
      </p>
    ))}
  </div>
);
