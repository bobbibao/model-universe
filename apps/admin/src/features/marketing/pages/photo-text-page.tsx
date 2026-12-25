import { Button, FormPage, FormPageSection, Image, Switch, useToast } from '@mu/ui';
import { useEffect, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { SelectField, TextAreaField } from '../../../components/forms/fields';
import { useUnsavedGuard } from '../../../hooks/use-unsaved-guard';
import { useWrite } from '../../../hooks/use-write';
import {
  AUTOMATIC,
  findPlace,
  FONT_SHARES,
  formOf,
  loadPhotoText,
  MAX_LINES,
  MAX_TEXT_LENGTH,
  type PhotoTextForm,
  type Place,
  postedPhotoUrl,
  PRICE_TOKEN,
  savePhotoText,
  SCALE,
  withPlace,
  writtenLines,
} from '../utils/photo-text';
import { PhotoTextStage } from '../components/photo-text-stage';

export { loadPhotoText as loader };

const SIZES = [
  { value: 's', label: 'Nhỏ' },
  { value: 'm', label: 'Vừa' },
  { value: 'l', label: 'Lớn' },
] as const;
const TYPING_PAUSE_MS = 350;

interface ISliderProps {
  readonly label: string;
  readonly shown: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly onChange: (value: number) => void;
}

const Slider = ({ label, shown, onChange, ...range }: ISliderProps) => (
  <label className="flex flex-col gap-1 text-sm font-medium">
    <span className="flex justify-between">
      {label} <span className="font-normal text-muted tabular-nums dark:text-bodydark">{shown}</span>
    </span>
    <input
      type="range"
      className="h-11 w-full accent-brand"
      {...range}
      onChange={({ target }) => {
        onChange(target.valueAsNumber);
      }}
    />
  </label>
);

/** The price or the note a product carries on its photos in posts and ads. */
export const Page = () => {
  const { product, photoText: loaded } = useLoaderData<typeof loadPhotoText>();
  const { notify } = useToast();
  const { write, headersFor, isBusy, problem } = useWrite();
  const [saved, setSaved] = useState(loaded);
  const [form, setForm] = useState<PhotoTextForm>(() => formOf(loaded));
  const [photoIndex, setPhotoIndex] = useState(0);
  const [found, setFound] = useState<Readonly<Record<string, Pick<Place, 'x' | 'y'>>>>({});

  const { id: productId } = product;
  const { photos, priceText } = saved;
  const { isEnabled, text, size } = form;
  const photoUrl = photos[photoIndex];
  const isChanged = JSON.stringify(form) !== JSON.stringify(formOf(saved));
  const guard = useUnsavedGuard(isChanged);
  const lines = writtenLines(text, priceText);
  const hasTooManyLines = text.split('\n').length > MAX_LINES;
  const ownPlace = form.placements.find((placed) => placed.photoUrl === photoUrl);
  const isAutomatic = ownPlace === undefined;
  const place = ownPlace ?? { ...AUTOMATIC, ...(photoUrl !== undefined && found[photoUrl]) };

  const change = (next: Partial<PhotoTextForm>): void => {
    setForm((current) => ({ ...current, ...next }));
  };
  const put = (next: Place | null): void => {
    if (photoUrl !== undefined) setForm((current) => withPlace(current, photoUrl, next));
  };

  // Where the server would write this text on a photo nobody placed it on.
  useEffect(() => {
    if (photoUrl === undefined || !isAutomatic || !text.trim() || hasTooManyLines) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      findPlace(productId, { isEnabled: true, text, size, placements: [] }, photoUrl).then(
        (point) => {
          if (isCurrent) setFound((current) => ({ ...current, [photoUrl]: point }));
        },
        // The top centre is shown instead; the server looks again when it draws.
        () => undefined,
      );
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [productId, photoUrl, isAutomatic, text, size, hasTooManyLines]);

  const save = async (): Promise<void> => {
    await write(async () => {
      const kept = await savePhotoText(productId, form, headersFor(form));
      setSaved(kept);
      setForm(formOf(kept));
      notify({ tone: 'success', title: 'Đã lưu chữ trên ảnh đăng.' });
    });
  };

  return (
    <>
      <FormPage
        title="Chữ trên ảnh đăng"
        subtitle={product.name}
        actions={
          <Button asChild variant="ghost">
            <Link to={`/products/${productId}`}>Về sản phẩm</Link>
          </Button>
        }
        banner={problem ? <Alert>{problem}</Alert> : undefined}
        statusText={isChanged ? 'Có thay đổi chưa lưu' : undefined}
        footerActions={
          <>
            <Button
              variant="secondary"
              disabled={!isChanged || isBusy}
              onClick={() => {
                setForm(formOf(saved));
              }}
            >
              Hoàn tác
            </Button>
            <Button isLoading={isBusy} disabled={!isChanged || hasTooManyLines} onClick={() => void save()}>
              Lưu chữ trên ảnh
            </Button>
          </>
        }
      >
        <FormPageSection
          title="Nội dung"
          description="Ghi lên ảnh sản phẩm trong bài đăng Facebook và ảnh quảng cáo. Ảnh trong cửa hàng không đổi."
        >
          <div className="flex flex-col gap-5">
            <Switch
              label="Ghi chữ lên ảnh khi đăng"
              checked={isEnabled}
              onCheckedChange={(next) => {
                change({ isEnabled: next });
              }}
            />
            {isEnabled ? (
              <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="flex flex-col items-start gap-2">
                  <TextAreaField
                    className="w-full"
                    label="Chữ trên ảnh"
                    rows={3}
                    maxLength={MAX_TEXT_LENGTH}
                    value={text}
                    error={hasTooManyLines ? `Viết tối đa ${MAX_LINES} dòng.` : undefined}
                    hint={`${PRICE_TOKEN} được thay bằng giá lúc đăng${priceText ? `, hiện là ${priceText}` : ''}.`}
                    onValueChange={(next) => {
                      change({ text: next });
                    }}
                  />
                  <Button
                    variant="secondary"
                    disabled={text.length + PRICE_TOKEN.length >= MAX_TEXT_LENGTH}
                    onClick={() => {
                      change({ text: `${text.trimEnd()} ${PRICE_TOKEN}`.trimStart() });
                    }}
                  >
                    Chèn giá
                  </Button>
                </div>
                <SelectField
                  label="Cỡ chữ"
                  value={size}
                  options={SIZES}
                  onValueChange={(next) => {
                    if (next) change({ size: next });
                  }}
                />
              </div>
            ) : null}
          </div>
        </FormPageSection>
        {photoUrl === undefined ? (
          <Alert tone="info">Sản phẩm chưa có ảnh. Hãy thêm ảnh ở trang sản phẩm trước.</Alert>
        ) : (
          <FormPageSection
            title="Vị trí trên từng ảnh"
            description={
              isAutomatic
                ? 'Vị trí tự động: chỗ ít chi tiết nhất. Kéo chữ, hoặc chạm vào ảnh, để tự đặt.'
                : 'Vị trí do bạn đặt cho ảnh này.'
            }
          >
            <div className="flex flex-col gap-5">
              {photos.length > 1 ? (
                <ul aria-label="Ảnh của sản phẩm" className="flex gap-2 overflow-x-auto pb-1">
                  {photos.map((url, index) => (
                    <li key={url} className="shrink-0">
                      <button
                        type="button"
                        aria-label={`Ảnh ${index + 1}`}
                        aria-pressed={index === photoIndex}
                        className={`block size-16 cursor-pointer overflow-hidden rounded-control border-2 ${index === photoIndex ? 'border-brand' : 'border-transparent'}`}
                        onClick={() => {
                          setPhotoIndex(index);
                        }}
                      >
                        <Image src={url} alt="" className="size-full" containerClassName="size-full" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <PhotoTextStage
                key={photoUrl}
                photoUrl={photoUrl}
                lines={isEnabled ? lines : []}
                place={place}
                fontShare={FONT_SHARES[size]}
                onMove={put}
              />
              {isEnabled ? (
                <div className="grid gap-5 sm:grid-cols-2">
                  <Slider
                    label="Phóng to, thu nhỏ trên ảnh này"
                    shown={`${Math.round(place.scale * 100)}%`}
                    {...SCALE}
                    step={0.05}
                    value={place.scale}
                    onChange={(scale) => {
                      put({ ...place, scale });
                    }}
                  />
                  <Slider
                    label="Xoay trên ảnh này"
                    shown={`${place.angle}°`}
                    min={-180}
                    max={180}
                    step={5}
                    value={place.angle}
                    onChange={(angle) => {
                      put({ ...place, angle });
                    }}
                  />
                </div>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  disabled={isAutomatic || !isEnabled}
                  onClick={() => {
                    put(null);
                  }}
                >
                  Đặt tự động
                </Button>
                {photos.length > 1 ? (
                  <Button
                    variant="secondary"
                    disabled={!isEnabled}
                    onClick={() => {
                      change({ placements: photos.map((url) => ({ ...place, photoUrl: url })) });
                    }}
                  >
                    Dùng vị trí này cho mọi ảnh
                  </Button>
                ) : null}
                {isChanged ? null : (
                  <Button asChild variant="ghost">
                    <a href={postedPhotoUrl(productId, photoUrl)} target="_blank" rel="noopener noreferrer">
                      Xem ảnh khi đăng
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </FormPageSection>
        )}
      </FormPage>
      {guard.question}
    </>
  );
};
