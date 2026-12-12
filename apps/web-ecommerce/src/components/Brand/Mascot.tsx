import './mascot.css';

// The shop's mascot, a crystal-armoured ram of emerald, ivory and gold standing on a star ring.
//   line   the line art, drawn in champagne gold with a light passing over it (on dark grounds: the footer);
//   emblem the full-colour art in a round frame with a slowly turning gold orbit (empty states, 404).
// Both float gently; motion stops for visitors who ask for reduced motion. Decorative only (aria-hidden).
export default function Mascot({
  variant = 'emblem',
  size = 160,
  className = '',
}: {
  variant?: 'line' | 'emblem';
  size?: number;
  className?: string;
}) {
  if (variant === 'line')
    return (
      <span className={`mu-mascot is-line ${className}`} style={{ width: size, height: size }} aria-hidden="true">
        <span className="mu-mascot-orbit" />
        <span className="mu-mascot-art" />
      </span>
    );
  return (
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
}
