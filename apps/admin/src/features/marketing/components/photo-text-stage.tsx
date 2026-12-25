import '@fontsource/be-vietnam-pro/900.css';
import { type KeyboardEvent, type PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { LINE_HEIGHT, MARGIN, type Place } from '../utils/photo-text';

const STEP = 0.01;
const BIG_STEP = 0.05;
const MOVES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const rounded = (value: number): number => Math.round(value * 10_000) / 10_000;
const within = (value: number, half: number): number =>
  Math.min(Math.max(value, Math.min(half, 0.5)), Math.max(1 - half, 0.5));

interface IPhotoTextStageProps {
  readonly photoUrl: string;
  readonly lines: readonly string[];
  readonly place: Place;
  /** The height of the letters as a share of the width of the photo, before the scale of the place. */
  readonly fontShare: number;
  readonly onMove: (place: Place) => void;
}

/** A photo with its text, as the server draws it. The text is dragged, or moved with the arrow keys. */
export const PhotoTextStage = ({ photoUrl, lines, place, fontShare, onMove }: IPhotoTextStageProps) => {
  const stage = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLButtonElement>(null);
  const grabbedAt = useRef({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [fit, setFit] = useState(1);
  /** The width of the photo against its height. */
  const [ratio, setRatio] = useState(1);
  const { x, y, scale, angle } = place;
  const text = lines.join('\n');

  // As on the server, a text that does not fit gets smaller as a whole.
  useLayoutEffect(() => {
    const photo = stage.current;
    const written = label.current;
    if (!photo || !written) return;
    const measure = (): void => {
      if (!photo.clientHeight || !written.offsetWidth) return;
      const turn = (angle * Math.PI) / 180;
      const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
      const [width, height] = [written.offsetWidth / fit, written.offsetHeight / fit];
      const next = Math.min(
        1,
        (photo.clientWidth * (angle ? 0.96 : 0.92)) / (width * cos + height * sin),
        (photo.clientHeight * (angle ? 0.96 : 0.6)) / (width * sin + height * cos),
      );
      if (Math.abs(next - fit) > 0.01) setFit(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(photo);
    return () => {
      observer.disconnect();
    };
  }, [angle, fit, fontShare, ratio, scale, text]);

  const moveTo = (toX: number, toY: number): void => {
    const photo = stage.current?.getBoundingClientRect();
    const written = label.current?.getBoundingClientRect();
    if (!photo?.width || !photo.height || !written) {
      onMove({ ...place, x: rounded(within(toX, 0)), y: rounded(within(toY, 0)) });
      return;
    }
    onMove({
      ...place,
      x: rounded(within(toX, written.width / 2 / photo.width + MARGIN)),
      y: rounded(within(toY, written.height / 2 / photo.height + MARGIN)),
    });
  };
  const pointerShare = ({ clientX, clientY }: PointerEvent) => {
    const { left = 0, top = 0, width = 1, height = 1 } = stage.current?.getBoundingClientRect() ?? {};
    return { x: (clientX - left) / width, y: (clientY - top) / height };
  };

  const start = (event: PointerEvent): void => {
    if (lines.length === 0) return;
    const at = pointerShare(event);
    // The text stays under the finger that took it; a tap elsewhere brings its middle there.
    const isOnText = label.current?.contains(event.target as Node) === true;
    grabbedAt.current = isOnText ? { x: at.x - x, y: at.y - y } : { x: 0, y: 0 };
    stage.current?.setPointerCapture(event.pointerId);
    setIsDragging(true);
    if (!isOnText) moveTo(at.x, at.y);
  };
  const drag = (event: PointerEvent): void => {
    if (!isDragging) return;
    const at = pointerShare(event);
    moveTo(at.x - grabbedAt.current.x, at.y - grabbedAt.current.y);
  };
  const end = (): void => {
    setIsDragging(false);
  };
  const nudge = (event: KeyboardEvent): void => {
    const move = MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    const step = event.shiftKey ? BIG_STEP : STEP;
    moveTo(x + move[0] * step, y + move[1] * step);
  };

  return (
    <div
      ref={stage}
      className="@container relative mx-auto touch-none overflow-hidden rounded-card select-none"
      style={{ aspectRatio: ratio, width: `min(100%, ${65 * ratio}vh)` }}
      onPointerDown={start}
      onPointerMove={drag}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <img
        src={photoUrl}
        alt=""
        draggable={false}
        className="block size-full"
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
          if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight);
        }}
      />
      {lines.length > 0 ? (
        <button
          ref={label}
          type="button"
          aria-label="Chữ trên ảnh: kéo hoặc dùng phím mũi tên để dời"
          className={`absolute text-center whitespace-pre text-white ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{
            left: `${x * 100}%`,
            top: `${y * 100}%`,
            transform: `translate(-50%, -50%) rotate(${angle}deg)`,
            fontSize: `${fontShare * scale * fit * 100}cqw`,
            // The font the server draws with; the pages themselves stop at semibold.
            fontWeight: 900,
            lineHeight: LINE_HEIGHT,
          }}
          onKeyDown={nudge}
        >
          {/* The edge lies below the letters, so that it does not make them thinner. */}
          <span aria-hidden="true" className="absolute inset-0" style={{ WebkitTextStroke: '0.13em #111111' }}>
            {text}
          </span>
          <span className="pointer-events-none relative">{text}</span>
        </button>
      ) : null}
    </div>
  );
};
