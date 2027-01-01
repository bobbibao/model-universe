import '@/styles/components/mascot.css';

export interface IMascotProps {
  readonly variant?: 'line' | 'emblem';
  readonly size?: number;
  readonly className?: string;
}

/** The ram of the shop: `line` in gold on dark grounds, `emblem` in full colour where a page has nothing else to show. */
export const Mascot = ({ variant = 'emblem', size = 160, className = '' }: IMascotProps) =>
  variant === 'line' ? (
    <span className={`mu-mascot is-line ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <span className="mu-mascot-orbit" />
      <span className="mu-mascot-art" />
    </span>
  ) : (
    <span className={`mu-mascot is-emblem ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <span className="mu-mascot-orbit" />
      <img
        className="mu-mascot-art"
        src="/brand/mascot/mascot-color-640.webp"
        srcSet="/brand/mascot/mascot-color-640.webp 640w, /brand/mascot/mascot-color-1200.webp 1200w"
        sizes={`${size}px`}
        width={size}
        height={size}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <span className="mu-mascot-glint" />
    </span>
  );
