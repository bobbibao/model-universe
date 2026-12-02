'use client';

import './social-overlay-editor.css';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type KeyboardEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import SocialOverlayApi, { type SocialOverlayState } from '@/core/client/api/SocialOverlay';
import { postedPhotoUrl } from '@/shared/marketing-selection';
import {
  OVERLAY_FONT,
  OVERLAY_FONT_SHARE,
  OVERLAY_LINE_HEIGHT,
  OVERLAY_MARGIN,
  OVERLAY_MAX_CHARS,
  OVERLAY_MAX_LINES,
  OVERLAY_MAX_SCALE,
  OVERLAY_MIN_SCALE,
  OVERLAY_MAX_WIDTH,
  OVERLAY_PRICE_TOKEN,
  OVERLAY_SIZES,
  overlayLines,
  placementFor,
  type SocialOverlay,
} from '@/shared/social-overlay';

type Point = { x: number; y: number };
const TOP_CENTRE: Point = { x: 0.5, y: 0.12 };
const round = (value: number) => Math.round(value * 10000) / 10000;
const clampScale = (value: number) => Math.min(OVERLAY_MAX_SCALE, Math.max(OVERLAY_MIN_SCALE, value));
// Degrees clockwise in -180..180, snapping to straight and quarter turns within 4 degrees.
const snapAngle = (value: number) => {
  let degrees = Math.round(value) % 360;
  if (degrees > 180) degrees -= 360;
  if (degrees <= -180) degrees += 360;
  for (const square of [-90, 0, 90, 180]) if (Math.abs(degrees - square) <= 4) return square;
  return degrees <= -176 ? 180 : degrees;
};

// The text written on the product's photos when they are posted (Facebook posts, ad images): what it says (the price
// fills in {gia}), how big, and where it sits on each photo. The admin drags it off the model, or taps the photo to put
// it there; a photo left alone gets the spot the server picks (the calmest, the top centre first). The preview is drawn
// in the browser with the server's proportions; "see as posted" opens the server's own drawing of the saved text.
export default function SocialOverlayEditor({ productId }: { productId: number }) {
  const t = useTranslations('socialOverlay');
  const [state, setState] = useState<SocialOverlayState | null>();
  const [draft, setDraft] = useState<SocialOverlay | null>(null);
  const [index, setIndex] = useState(0);
  const [suggested, setSuggested] = useState<Record<string, Point>>({});
  const [ratio, setRatio] = useState(1);
  const [fit, setFit] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const grab = useRef<Point>({ x: 0, y: 0 });
  const mode = useRef<'move' | 'scale' | 'angle'>('move');
  const handleStart = useRef({ distance: 1, scale: 1 });

  useEffect(() => {
    let active = true;
    SocialOverlayApi.get(productId).then((loaded) => {
      if (!active) return;
      setState(loaded ?? null);
      setDraft(loaded?.overlay ?? null);
    });
    return () => {
      active = false;
    };
  }, [productId]);

  const photo = state?.photos[index];
  const explicit = draft && photo ? placementFor(draft, photo) : undefined;
  const place: Point = explicit ?? (photo ? suggested[photo] : undefined) ?? TOP_CENTRE;
  const lines = draft && state ? overlayLines(draft.text, state.price) : [];
  const share = draft ? OVERLAY_FONT_SHARE[draft.size] : OVERLAY_FONT_SHARE.m;
  const scale = explicit?.scale ?? 1;
  const angle = explicit?.angle ?? 0;
  const joined = lines.join('\n');

  // A photo with no saved place: ask the server where this text would go on it.
  const text = draft?.text ?? '';
  const size = draft?.size ?? 'm';
  useEffect(() => {
    if (!photo || explicit || !text.trim()) return;
    const timer = window.setTimeout(() => {
      SocialOverlayApi.suggest(productId, { enabled: true, text, size }, photo).then((point) => {
        if (point) setSuggested((current) => ({ ...current, [photo]: point }));
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [productId, photo, explicit, text, size]);

  // Shrink the whole text when a line is wider than the photo allows (as the server does).
  useLayoutEffect(() => {
    const stage = stageRef.current,
      element = textRef.current;
    if (!stage || !element) return;
    const measure = () => {
      // Nothing to measure until the photo and the text have a size (a collapsed stage would shrink the text to 0).
      if (!stage.clientWidth || !stage.clientHeight || !element.offsetWidth || !element.offsetHeight) return;
      // As the server does: the turned block's bounding box must fit (96% of the photo when turned; else 92% of the
      // width and 60% of the height).
      const flatWidth = element.offsetWidth / fit,
        flatHeight = element.offsetHeight / fit;
      const radians = (angle * Math.PI) / 180;
      const naturalWidth = Math.abs(flatWidth * Math.cos(radians)) + Math.abs(flatHeight * Math.sin(radians)),
        naturalHeight = Math.abs(flatWidth * Math.sin(radians)) + Math.abs(flatHeight * Math.cos(radians));
      const next = Math.max(
        0.1,
        Math.min(
          1,
          (stage.clientWidth * (angle ? 0.96 : OVERLAY_MAX_WIDTH)) / Math.max(1, naturalWidth),
          (stage.clientHeight * (angle ? 0.96 : 0.6)) / Math.max(1, naturalHeight),
        ),
      );
      if (Math.abs(next - fit) > 0.01) setFit(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [fit, joined, share, ratio, scale, angle]);

  // Moving keeps the text's own size and angle; resizing or turning keeps its spot (the automatic one included).
  const setPlacement = useCallback(
    (point: Point | null, transform?: { scale?: number; angle?: number }) => {
      if (!photo) return;
      setDraft((current) => {
        if (!current) return current;
        const previous = current.positions.find((placement) => placement.src === photo);
        const others = current.positions.filter((placement) => placement.src !== photo);
        if (!point) return { ...current, positions: others };
        const nextScale = transform?.scale ?? previous?.scale ?? 1;
        const nextAngle = transform?.angle ?? previous?.angle ?? 0;
        return {
          ...current,
          positions: [
            ...others,
            {
              src: photo,
              x: round(point.x),
              y: round(point.y),
              ...(Math.abs(nextScale - 1) > 0.005 ? { scale: Math.round(nextScale * 100) / 100 } : {}),
              ...(nextAngle ? { angle: nextAngle } : {}),
            },
          ],
        };
      });
    },
    [photo],
  );
  const setTransform = (transform: { scale?: number; angle?: number }) => setPlacement(place, transform);

  // The text's centre at a pointer position, kept inside the photo's margin.
  const pointAt = (clientX: number, clientY: number): Point | null => {
    const stage = stageRef.current?.getBoundingClientRect();
    const box = textRef.current?.getBoundingClientRect();
    if (!stage || !box) return null;
    const halfW = box.width / 2 / stage.width + OVERLAY_MARGIN,
      halfH = box.height / 2 / stage.height + OVERLAY_MARGIN;
    const clamp = (value: number, half: number) =>
      Math.min(Math.max(value, Math.min(half, 0.5)), Math.max(1 - half, 0.5));
    return {
      x: clamp((clientX - stage.left) / stage.width - grab.current.x, halfW),
      y: clamp((clientY - stage.top) / stage.height - grab.current.y, halfH),
    };
  };

  // The text's centre on screen, for resizing (distance from it) and turning (direction from it).
  const centre = () => {
    const stage = stageRef.current?.getBoundingClientRect();
    return stage ? { x: stage.left + place.x * stage.width, y: stage.top + place.y * stage.height } : null;
  };
  const startTransform = (event: PointerEvent<HTMLElement>, kind: 'scale' | 'angle') => {
    if (!draft?.enabled) return;
    const middle = centre();
    if (!middle) return;
    event.preventDefault();
    event.stopPropagation();
    mode.current = kind;
    handleStart.current = {
      distance: Math.max(8, Math.hypot(event.clientX - middle.x, event.clientY - middle.y)),
      scale,
    };
    stageRef.current?.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const startDrag = (event: PointerEvent<HTMLElement>, fromText: boolean) => {
    if (!draft?.enabled || !lines.length) return;
    const stage = stageRef.current?.getBoundingClientRect();
    if (!stage) return;
    event.preventDefault();
    mode.current = 'move';
    // Dragging the text keeps the spot where it was grabbed; a tap elsewhere on the photo puts the text's centre there.
    grab.current = fromText
      ? {
          x: (event.clientX - stage.left) / stage.width - place.x,
          y: (event.clientY - stage.top) / stage.height - place.y,
        }
      : { x: 0, y: 0 };
    stageRef.current?.setPointerCapture(event.pointerId);
    setDragging(true);
    if (!fromText) {
      const point = pointAt(event.clientX, event.clientY);
      if (point) setPlacement(point);
    }
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    if (!dragging) return;
    if (mode.current === 'scale') {
      const middle = centre();
      if (!middle) return;
      const distance = Math.hypot(event.clientX - middle.x, event.clientY - middle.y);
      setTransform({ scale: clampScale((handleStart.current.scale * distance) / handleStart.current.distance) });
      return;
    }
    if (mode.current === 'angle') {
      const middle = centre();
      if (!middle) return;
      // The turn handle sits straight above the text: pointing up is 0 degrees.
      const raw = (Math.atan2(event.clientY - middle.y, event.clientX - middle.x) * 180) / Math.PI + 90;
      setTransform({ angle: snapAngle(raw) });
      return;
    }
    const point = pointAt(event.clientX, event.clientY);
    if (point) setPlacement(point);
  };
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    if (!dragging) return;
    stageRef.current?.releasePointerCapture(event.pointerId);
    setDragging(false);
  };
  const nudge = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      setTransform({ scale: clampScale(scale + (event.key === '-' ? -0.1 : 0.1)) });
      return;
    }
    if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      setTransform({ angle: snapAngle(angle + (event.key === '[' ? -5 : 5)) });
      return;
    }
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setPlacement({ x: Math.min(1, Math.max(0, place.x + move.x)), y: Math.min(1, Math.max(0, place.y + move.y)) });
  };

  const topCentre = () => {
    const stage = stageRef.current?.getBoundingClientRect();
    const box = textRef.current?.getBoundingClientRect();
    setPlacement({ x: 0.5, y: stage && box ? OVERLAY_MARGIN + box.height / 2 / stage.height : TOP_CENTRE.y });
  };
  const applyEverywhere = () =>
    state &&
    setDraft((current) =>
      current
        ? { ...current, positions: state.photos.map((src) => ({ src, x: round(place.x), y: round(place.y) })) }
        : current,
    );
  const insertPrice = () => {
    if (!draft) return;
    const area = textareaRef.current;
    const start = area?.selectionStart ?? draft.text.length,
      end = area?.selectionEnd ?? draft.text.length;
    const next = `${draft.text.slice(0, start)}${OVERLAY_PRICE_TOKEN}${draft.text.slice(end)}`;
    if (next.length <= OVERLAY_MAX_CHARS) setDraft({ ...draft, text: next });
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + OVERLAY_PRICE_TOKEN.length, start + OVERLAY_PRICE_TOKEN.length);
    });
  };
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const saved = await SocialOverlayApi.save(productId, draft);
    setSaving(false);
    if (saved) {
      setState(saved);
      setDraft(saved.overlay);
    }
  };

  if (state === undefined) return <p className="so-note">{t('loading')}</p>;
  if (!state || !draft) return <p className="so-note">{t('loadFailed')}</p>;
  if (!state.photos.length) return <p className="so-note">{t('noPhotos')}</p>;

  const dirty = JSON.stringify(draft) !== JSON.stringify(state.overlay);
  const tooManyLines = draft.text.split('\n').length > OVERLAY_MAX_LINES;
  const customCount = draft.positions.length;

  return (
    <div className="so-editor">
      <div className="so-canvas">
        <div
          ref={stageRef}
          className={`so-stage${draft.enabled ? '' : ' is-off'}${dragging ? ' is-dragging' : ''}`}
          style={{ aspectRatio: String(ratio), width: `min(100%, calc(66vh * ${ratio}))` }}
          onPointerDown={(event) => startDrag(event, false)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- the stored photo as it is, to place text on it */}
          <img
            src={photo}
            alt=""
            draggable={false}
            onLoad={(event) => {
              const image = event.currentTarget;
              if (image.naturalWidth && image.naturalHeight) setRatio(image.naturalWidth / image.naturalHeight);
            }}
          />
          {draft.enabled && lines.length > 0 && (
            <div
              className="so-text-box"
              style={{
                left: `${place.x * 100}%`,
                top: `${place.y * 100}%`,
                transform: `translate(-50%, -50%) rotate(${angle}deg)`,
              }}
            >
              <button
                ref={textRef}
                type="button"
                className="so-text"
                style={{
                  fontSize: `${share * scale * fit * 100}cqw`,
                  fontFamily: OVERLAY_FONT,
                  lineHeight: OVERLAY_LINE_HEIGHT,
                }}
                aria-label={t('dragLabel')}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  startDrag(event, true);
                }}
                onKeyDown={nudge}
              >
                {joined}
              </button>
              <span
                className="so-handle is-angle"
                role="presentation"
                title={t('turnHandle')}
                onPointerDown={(event) => startTransform(event, 'angle')}
              />
              <span
                className="so-handle is-scale"
                role="presentation"
                title={t('sizeHandle')}
                onPointerDown={(event) => startTransform(event, 'scale')}
              />
            </div>
          )}
        </div>
        <div className="so-stage-tools">
          <span className="so-place-state">{explicit ? t('placedByHand') : t('placedAuto')}</span>
          <button type="button" onClick={topCentre} disabled={!draft.enabled}>
            {t('topCentre')}
          </button>
          <button type="button" onClick={() => setPlacement(null)} disabled={!draft.enabled || !explicit}>
            {t('auto')}
          </button>
          {(scale !== 1 || angle !== 0) && (
            <button type="button" onClick={() => setTransform({ scale: 1, angle: 0 })} disabled={!draft.enabled}>
              {t('straighten')}
            </button>
          )}
          {state.photos.length > 1 && (
            <button type="button" onClick={applyEverywhere} disabled={!draft.enabled}>
              {t('everywhere')}
            </button>
          )}
          <a
            href={postedPhotoUrl(
              productId,
              photo ?? '',
              `${state.overlay.text}|${JSON.stringify(state.overlay.positions)}`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={dirty}
            title={dirty ? t('saveFirst') : undefined}
            onClick={(event) => dirty && event.preventDefault()}
          >
            {t('seeAsPosted')} ↗
          </a>
        </div>
        {state.photos.length > 1 && (
          <div className="so-thumbs" role="listbox" aria-label={t('photos')}>
            {state.photos.map((src, i) => (
              <button
                key={src}
                type="button"
                role="option"
                aria-selected={i === index}
                onClick={() => {
                  setIndex(i);
                  setFit(1);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- small copies of the stored photos */}
                <img src={src} alt={t('photoN', { n: i + 1 })} />
                {placementFor(draft, src) && <span className="so-thumb-dot" aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
      </div>

      <aside className="so-panel">
        <label className="so-switch">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })}
          />
          <span>
            <strong>{t('enabled')}</strong>
            <small>{t('enabledHint')}</small>
          </span>
        </label>

        <div className="so-field">
          <label htmlFor="so-text">{t('text')}</label>
          <textarea
            id="so-text"
            ref={textareaRef}
            rows={3}
            maxLength={OVERLAY_MAX_CHARS}
            value={draft.text}
            disabled={!draft.enabled}
            aria-invalid={tooManyLines || undefined}
            onChange={(event) => setDraft({ ...draft, text: event.target.value })}
          />
          <div className="so-field-row">
            <button type="button" className="so-chip" onClick={insertPrice} disabled={!draft.enabled}>
              {t('insertPrice', { price: state.priceText || '—' })}
            </button>
            <span className={tooManyLines ? 'is-error' : ''}>
              {tooManyLines
                ? t('tooManyLines', { max: OVERLAY_MAX_LINES })
                : `${draft.text.length}/${OVERLAY_MAX_CHARS}`}
            </span>
          </div>
          <p className="so-hint">{t('textHint', { token: OVERLAY_PRICE_TOKEN, price: state.priceText || '—' })}</p>
        </div>

        <div className="so-field">
          <span className="so-label">{t('size')}</span>
          <div className="so-segments" role="radiogroup" aria-label={t('size')}>
            {OVERLAY_SIZES.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={draft.size === option}
                disabled={!draft.enabled}
                onClick={() => {
                  setDraft({ ...draft, size: option });
                  setFit(1);
                }}
              >
                {t(`size_${option}`)}
              </button>
            ))}
          </div>
        </div>

        <p className="so-hint">{t('placeHint', { count: customCount, total: state.photos.length })}</p>

        <div className="so-actions">
          <button type="button" onClick={() => setDraft(state.overlay)} disabled={!dirty || saving}>
            {t('reset')}
          </button>
          <button type="button" className="is-primary" onClick={save} disabled={!dirty || saving || tooManyLines}>
            {saving ? t('saving') : t('save')}
          </button>
        </div>
        <p className="so-hint">{t('channelsHint')}</p>
      </aside>
    </div>
  );
}
