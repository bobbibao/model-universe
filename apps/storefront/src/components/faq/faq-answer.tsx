const STEP = /\s*(?:;\s*)?\b\d\)\s+/;

/** "Intro: 1) first; 2) second." reads as the intro and a numbered list; any other answer is one paragraph. */
export const FaqAnswer = ({ text }: { readonly text: string }) => {
  const [intro, ...steps] = text.split(STEP);
  if (steps.length < 2) return <p className="faq-answer">{text}</p>;
  return (
    <div className="faq-answer">
      {intro ? <p>{intro}</p> : null}
      <ol>
        {steps.map((step) => (
          <li key={step}>{step.replace(/[;.]\s*$/, '')}</li>
        ))}
      </ol>
    </div>
  );
};
