'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

// Longer than this many characters, the description opens folded (decided from the text so server and client agree).
const FOLD_AT_CHARS = 420;
// The folded height (keep in step with .product-description.is-folded in commerce-experience.css), plus the slack
// below which folding would hide only a line or two.
const FOLDED_PX = 280;
const SLACK_PX = 72;

// The product description as large marketplaces show it: the first lines with a fade and "Xem thêm", the whole text
// one tap away. The full text is always in the page (search engines and screen readers read all of it); only its
// height is clipped. Folding back scrolls to the section's top so the reader is not left far down the page.
const ProductDescription = ({ text }: { text: string }) => {
  const t = useTranslations('commerceUX');
  const id = useId();
  const section = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [foldable, setFoldable] = useState(text.length > FOLD_AT_CHARS);
  const [open, setOpen] = useState(false);

  // A short text with many line breaks can still be tall, and a long one may fit on a wide screen.
  useEffect(() => {
    const element = body.current;
    if (!element) return;
    const measure = () => setFoldable(element.scrollHeight > FOLDED_PX + SLACK_PX);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text]);

  const paragraphs = text.split(/\n{2,}/).filter((part) => part.trim());
  const toggle = () => {
    if (open) section.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setOpen(!open);
  };

  return (
    <div ref={section} className={`product-description ${foldable && !open ? 'is-folded' : ''}`}>
      <div ref={body} id={id} className="product-description-body">
        {paragraphs.map((part, index) => (
          <p key={index}>{part.trim()}</p>
        ))}
      </div>
      {foldable && (
        <button
          type="button"
          className="product-description-toggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={toggle}
        >
          {open ? t('showLess') : t('showMore')}
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </div>
  );
};

export default ProductDescription;
