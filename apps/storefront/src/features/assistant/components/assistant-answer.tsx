import { safeReturnPath, withoutLocale } from '@/features/session/return-path';
import { Link } from '@/i18n/navigation';

const MARKUP = /(\[[^\]]+\]\([^\s)]+\)|\*\*[^*]+\*\*)/;
const LINK = /^\[([^\]]+)\]\(([^\s)]+)\)$/;
const BOLD = /^\*\*([^*]+)\*\*$/;
const HEADING = /^#{1,6}\s+/;
const LIST_ITEM = /^\s*[-*]\s+/;

const Part = ({ text }: { readonly text: string }) => {
  const [, label, address] = LINK.exec(text) ?? [];
  if (label !== undefined) {
    // The words are the model's: they lead to pages of this shop only.
    const path = safeReturnPath(address);
    return path === undefined ? (
      label
    ) : (
      <Link href={withoutLocale(path)} className="font-semibold text-brand underline underline-offset-2">
        {label}
      </Link>
    );
  }
  const bold = BOLD.exec(text)?.[1];
  return bold === undefined ? text : <strong className="font-semibold">{bold}</strong>;
};

/** The few marks the assistant writes with. Anything else, HTML too, stays the text it is. */
export const AssistantAnswer = ({ text }: { readonly text: string }) => (
  <div className="space-y-2 text-sm leading-6 wrap-anywhere">
    {text
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line, index) => {
        const words = line.replace(HEADING, '').replace(LIST_ITEM, '');
        const isItem = LIST_ITEM.test(line);
        return (
          <p key={index} className={isItem ? 'relative pl-4 before:absolute before:left-0 before:content-["•"]' : ''}>
            {words
              .split(MARKUP)
              .filter(Boolean)
              .map((part, at) => (
                <Part key={at} text={part} />
              ))}
          </p>
        );
      })}
  </div>
);
