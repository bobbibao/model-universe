import { useState } from 'react';
import { cssVariables } from '@/lib/dom/css-variables';

const PIECES = 72;
const COLORS = ['#ff3d5a', '#ff7a1a', '#ffd23f', '#ffffff', '#ff4fa3', '#ffe08a'];

/** Every fourth piece rains down after the burst. */
const isRain = (index: number): boolean => index % 4 === 0;

const pieceStyle = (index: number) => {
  const angle = Math.random() * Math.PI * 2;
  const distance = 200 + Math.random() * 460;
  const [delay, time] = isRain(index)
    ? [0.6 + Math.random() * 1.6, 2.6 + Math.random() * 1.6]
    : [Math.random() * 0.3, 1.5 + Math.random() * 1.2];
  return cssVariables({
    '--x': `${String(Math.round(Math.cos(angle) * distance))}px`,
    '--y': `${String(Math.round(Math.sin(angle) * distance * 0.75 - 140))}px`,
    '--sx': `${String(Math.round(Math.random() * 100))}vw`,
    '--r': `${String(Math.round(Math.random() * 900 - 450))}deg`,
    '--d': `${delay.toFixed(2)}s`,
    '--t': `${time.toFixed(2)}s`,
    '--c': COLORS[index % COLORS.length] ?? '',
    '--w': `${String(6 + Math.round(Math.random() * 6))}px`,
    '--h': `${String(index % 3 === 0 ? 6 : 12 + Math.round(Math.random() * 10))}px`,
  });
};

/** Streamers fly out from the large number, then pieces in the shape of price tags rain down. */
export const SaleBurst = () => {
  const [styles] = useState(() => Array.from({ length: PIECES }, (_, index) => pieceStyle(index)));
  return (
    <div className="sale-fx-burst" aria-hidden="true">
      {styles.map((style, index) => (
        <i key={index} className={isRain(index) ? 'is-rain' : undefined} style={style} />
      ))}
    </div>
  );
};
