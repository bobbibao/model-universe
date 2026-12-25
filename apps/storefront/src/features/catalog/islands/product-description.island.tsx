'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { type DescriptionBlock, descriptionBlocks } from '../description-blocks';

/** Decided from the text first, so that the server and the browser agree; then the real height counts. */
const FOLD_AT_CHARS = 420;
/** As in `.product-description.is-folded`. */
const FOLDED_PX = 280;
const FOLDED_WIDE_PX = 440;
/** Folding would hide only a line or two below this. */
const SLACK_PX = 72;

const Block = ({ block }: { readonly block: DescriptionBlock }) => {
  switch (block.kind) {
    case 'lead':
      return <p className="pd-lead">{block.text}</p>;
    case 'facts':
      return (
        <dl className="pd-facts">
          {block.facts.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      );
    case 'list':
      return (
        <ul className="pd-list">
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
    case 'note':
      return (
        <p className="pd-note">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M4 10.5 12 4l8 6.5V20H4z" strokeLinejoin="round" />
            <path d="M9.5 20v-5.5h5V20" strokeLinejoin="round" />
          </svg>
          <span>{block.text}</span>
        </p>
      );
    case 'text':
      return <p>{block.text}</p>;
  }
};

/** A long text opens folded. All of it stays in the page for search engines and screen readers. */
export const ProductDescriptionIsland = ({ text }: { readonly text: string }) => {
  const t = useTranslations('commerceUX');
  const id = useId();
  const section = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [isFoldable, setIsFoldable] = useState(text.length > FOLD_AT_CHARS);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const element = body.current;
    if (!element) return undefined;
    const measure = (): void => {
      const foldedPx = matchMedia('(min-width: 1024px)').matches ? FOLDED_WIDE_PX : FOLDED_PX;
      setIsFoldable(element.scrollHeight > foldedPx + SLACK_PX);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [text]);

  return (
    <div ref={section} className={`product-description ${isFoldable && !isOpen ? 'is-folded' : ''}`}>
      <div ref={body} id={id} className="product-description-body">
        {descriptionBlocks(text).map((block, index) => (
          <Block key={index} block={block} />
        ))}
      </div>
      {isFoldable ? (
        <button
          type="button"
          className="product-description-toggle"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => {
            if (isOpen) section.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
            setIsOpen(!isOpen);
          }}
        >
          {t(isOpen ? 'showLess' : 'showMore')}
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d={isOpen ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ) : null}
    </div>
  );
};
