import { useState } from 'react';
import { cssVariables } from '@/lib/dom/css-variables';

const PIECES = 64;
const COLORS = ['#e3b341', '#f4d27a', '#1f9d6b', '#7ee0b5', '#ffffff', '#102a43'];

const pieceStyle = (index: number) => {
  const angle = Math.random() * Math.PI * 2;
  const distance = 180 + Math.random() * 420;
  const isRound = index % 3 === 0;
  return cssVariables({
    '--x': `${String(Math.round(Math.cos(angle) * distance))}px`,
    '--y': `${String(Math.round(Math.sin(angle) * distance * 0.7 - 120))}px`,
    '--r': `${String(Math.round(Math.random() * 720 - 360))}deg`,
    '--d': `${(Math.random() * 0.25).toFixed(2)}s`,
    '--t': `${(1.6 + Math.random() * 1.2).toFixed(2)}s`,
    '--c': COLORS[index % COLORS.length] ?? '',
    '--w': `${String(6 + Math.round(Math.random() * 6))}px`,
    '--h': `${String(isRound ? 6 : 12 + Math.round(Math.random() * 8))}px`,
    '--br': isRound ? '50%' : '2px',
  });
};

/** One burst from the middle of the screen: each piece flies to a place of its own, turns and falls. */
export const Confetti = () => {
  const [styles] = useState(() => Array.from({ length: PIECES }, (_, index) => pieceStyle(index)));
  return (
    <div className="reward-fx-confetti" aria-hidden="true">
      {styles.map((style, index) => (
        <i key={index} style={style} />
      ))}
    </div>
  );
};

const SPARKLES = [
  { left: '10%', top: '20%', ...cssVariables({ '--s': '18px', '--d': '0.2s' }) },
  { left: '84%', top: '14%', ...cssVariables({ '--s': '24px', '--d': '0.7s' }) },
  { left: '76%', top: '58%', ...cssVariables({ '--s': '14px', '--d': '1.1s' }) },
  { left: '16%', top: '62%', ...cssVariables({ '--s': '12px', '--d': '1.5s' }) },
  { left: '60%', top: '8%', ...cssVariables({ '--s': '10px', '--d': '0.4s' }) },
];

export const Sparkles = () =>
  SPARKLES.map((style) => (
    <svg key={style.left} className="reward-fx-sparkle" style={style} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0z" />
    </svg>
  ));

const MOTES = Array.from({ length: 14 }, (_, index) => ({
  left: `${String((index * 37) % 100)}%`,
  ...cssVariables({
    '--d': `${((index * 0.53) % 4).toFixed(2)}s`,
    '--t': `${(4 + ((index * 0.7) % 3)).toFixed(2)}s`,
    '--s': `${String(2 + (index % 3))}px`,
  }),
}));

/** Gold dust that rises through the dark lower half of the card. */
export const Motes = () => (
  <div className="reward-fx-motes" aria-hidden="true">
    {MOTES.map((style, index) => (
      <i key={index} style={style} />
    ))}
  </div>
);
