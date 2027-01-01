const STEP_MS = 75;

export interface IRevealTextProps {
  readonly text: string;
  /** When the first word starts. */
  readonly startMs?: number | undefined;
}

/** A title whose words rise into their line one after the other. Screen readers get the text in one piece. */
export const RevealText = ({ text, startMs = 0 }: IRevealTextProps) => (
  <>
    <span className="sr-only">{text}</span>
    <span aria-hidden="true">
      {text.split(' ').map((word, index) => (
        <span key={index}>
          {index > 0 ? ' ' : null}
          <span className="inline-block animate-word" style={{ animationDelay: `${startMs + index * STEP_MS}ms` }}>
            {word}
          </span>
        </span>
      ))}
    </span>
  </>
);
