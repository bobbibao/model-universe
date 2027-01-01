const STEP_MS = 16;

export interface IRevealTextProps {
  readonly text: string;
}

/** A short title whose letters rise into view one after the other. Screen readers get the text in one piece. */
export const RevealText = ({ text }: IRevealTextProps) => {
  // Composed, so that a Vietnamese letter and its marks move as one.
  const words = text.normalize('NFC').split(' ');
  const startOf = (wordIndex: number): number =>
    words.slice(0, wordIndex).reduce((sum, word) => sum + word.length + 1, 0);
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, wordIndex) => (
          <span key={wordIndex}>
            {wordIndex > 0 ? ' ' : null}
            {/* The room above and below is for the marks of the letters, which the edge would cut. */}
            <span className="-my-[0.25em] inline-flex overflow-clip py-[0.25em] align-baseline">
              {Array.from(word, (letter, index) => (
                <span
                  key={index}
                  className="inline-block animate-letter"
                  style={{ animationDelay: `${(startOf(wordIndex) + index) * STEP_MS}ms` }}
                >
                  {letter}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
};
