import { Button, FormPageSection, Icon, IconButton, Image } from '@mu/ui';
import { useRef, useState } from 'react';
import { Alert } from '../../../components/feedback/alert';
import { problemMessage } from '../../../lib/api/api-problem';
import { type Asset, type IMediaChoice, uploadAsset } from '../utils/draft';

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const VIDEO_TYPES = ['video/mp4'];
const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const Media = ({ choice: { kind, url, title } }: { readonly choice: IMediaChoice }) =>
  kind === 'video' ? (
    <video src={url} muted preload="metadata" aria-label={title} className="size-full object-cover" />
  ) : (
    <Image src={url} alt={title} className="size-full" containerClassName="size-full" />
  );

interface IDraftMediaProps {
  readonly choices: readonly IMediaChoice[];
  readonly mediaKeys: readonly string[];
  readonly isVideo: boolean;
  /** A post takes as many as wanted, an ad one. */
  readonly canTakeMany: boolean;
  readonly onChange: (mediaKeys: readonly string[]) => void;
  /** Files that are in the library from now on. */
  readonly onUpload: (assets: readonly Asset[]) => void;
}

export const DraftMedia = ({ choices, mediaKeys, isVideo, canTakeMany, onChange, onUpload }: IDraftMediaProps) => {
  const input = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const types = isVideo ? VIDEO_TYPES : PICTURE_TYPES;
  const chosen = mediaKeys.flatMap((key) => choices.find((choice) => choice.key === key) ?? []);

  const upload = async (files: readonly File[]): Promise<void> => {
    if (files.some(({ type, size }) => !types.includes(type) || size > MAX_FILE_BYTES)) {
      setProblem(isVideo ? 'Chỉ nhận video MP4, tối đa 50 MB.' : 'Chỉ nhận ảnh JPG, PNG, WebP hoặc GIF, tối đa 50 MB.');
      return;
    }
    setProblem(undefined);
    setIsUploading(true);
    const saved: Asset[] = [];
    try {
      for (const file of files) saved.push(await uploadAsset(file));
    } catch (error) {
      setProblem(`Đã tải lên ${saved.length}/${files.length} tệp. ${problemMessage(error)}`);
    } finally {
      // Those that went through are kept.
      if (saved.length > 0) onUpload(saved);
      setIsUploading(false);
    }
  };
  const move = (index: number, step: -1 | 1): void => {
    const next = [...mediaKeys];
    const [moved] = next.splice(index, 1);
    if (moved !== undefined) next.splice(index + step, 0, moved);
    onChange(next);
  };
  const toggle = (key: string): void => {
    if (mediaKeys.includes(key)) onChange(mediaKeys.filter((taken) => taken !== key));
    else onChange(canTakeMany ? [...mediaKeys, key] : [key]);
  };

  return (
    <FormPageSection
      title={isVideo ? 'Video' : 'Ảnh'}
      description={canTakeMany ? 'Ảnh đầu tiên là ảnh bìa của bài đăng.' : 'Quảng cáo dùng một tệp.'}
    >
      <div className="flex flex-col gap-4">
        {chosen.length > 0 ? (
          <ol aria-label="Đã chọn, theo thứ tự đăng" className="flex flex-wrap gap-3">
            {chosen.map((choice, index) => (
              <li key={choice.key} className="flex w-36 flex-col gap-1">
                <span className="block aspect-square overflow-hidden rounded-control">
                  <Media choice={choice} />
                </span>
                <span className="flex items-center justify-between">
                  {canTakeMany ? (
                    <IconButton
                      variant="ghost"
                      aria-label={`Đưa ảnh ${index + 1} lên trước`}
                      disabled={index === 0}
                      onClick={() => {
                        move(index, -1);
                      }}
                    >
                      <Icon name="chevron-left" size={18} />
                    </IconButton>
                  ) : null}
                  <IconButton
                    variant="ghost"
                    aria-label={`Bỏ tệp ${index + 1}`}
                    onClick={() => {
                      toggle(choice.key);
                    }}
                  >
                    <Icon name="close" size={18} />
                  </IconButton>
                  {canTakeMany ? (
                    <IconButton
                      variant="ghost"
                      aria-label={`Đưa ảnh ${index + 1} ra sau`}
                      disabled={index === chosen.length - 1}
                      onClick={() => {
                        move(index, 1);
                      }}
                    >
                      <Icon name="chevron-right" size={18} />
                    </IconButton>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        {choices.length > 0 ? (
          <ul aria-label="Thư viện" className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
            {choices.map((choice) => {
              const isChosen = mediaKeys.includes(choice.key);
              return (
                <li key={choice.key}>
                  <button
                    type="button"
                    aria-pressed={isChosen}
                    aria-label={choice.title}
                    className={`block aspect-square w-full cursor-pointer overflow-hidden rounded-control border-2 ${isChosen ? 'border-brand' : 'border-transparent'}`}
                    onClick={() => {
                      toggle(choice.key);
                    }}
                  >
                    <Media choice={choice} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted dark:text-bodydark">
            {isVideo ? 'Chưa có video nào.' : 'Chọn sản phẩm để dùng ảnh của chúng, hoặc tải ảnh lên.'}
          </p>
        )}
        {problem ? <Alert>{problem}</Alert> : null}
        <Button
          variant="secondary"
          className="self-start"
          isLoading={isUploading}
          onClick={() => input.current?.click()}
        >
          {isVideo ? 'Tải video lên' : 'Tải ảnh lên'}
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          multiple={canTakeMany}
          accept={types.join(',')}
          aria-label="Tệp cho chiến dịch"
          onChange={({ target }) => {
            const files = [...(target.files ?? [])];
            target.value = '';
            if (files.length > 0) void upload(files);
          }}
        />
      </div>
    </FormPageSection>
  );
};
