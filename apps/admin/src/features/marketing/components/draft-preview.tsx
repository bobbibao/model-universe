import { FormPageSection, formatVnd } from '@mu/ui';
import { CHANNELS, type IDraftForm, type IMediaChoice, linesOf, totalVndOf } from '../utils/draft';
import { Media } from './draft-media';

const MAX_SHOWN = 4;

const textsOf = (form: IDraftForm): { readonly title?: string; readonly text: string } => {
  switch (form.channel) {
    case 'facebook':
      return { text: form.message };
    case 'meta':
      return { title: form.headline, text: form.primaryText };
    case 'google':
      // Google puts up to three headlines and two descriptions together.
      return {
        title: linesOf(form.headlines).slice(0, 3).join(' | '),
        text: linesOf(form.descriptions).slice(0, 2).join(' '),
      };
    case 'tiktok':
      return { text: form.adText };
  }
};

interface IDraftPreviewProps {
  readonly form: IDraftForm;
  readonly media: readonly IMediaChoice[];
}

export const DraftPreview = ({ form, media }: IDraftPreviewProps) => {
  const { title, text } = textsOf(form);
  return (
    <FormPageSection title="Xem trước" description={CHANNELS[form.channel]}>
      <div className="flex flex-col gap-3 text-sm">
        <p className="max-h-96 overflow-y-auto break-words whitespace-pre-wrap">
          {text.trim() || <span className="text-muted dark:text-bodydark">Nội dung sẽ xuất hiện ở đây.</span>}
        </p>
        {media.length > 0 ? (
          <div className={`grid gap-1 ${media.length > 1 ? 'grid-cols-2' : ''}`}>
            {media.slice(0, MAX_SHOWN).map((choice, index) => (
              <span key={choice.key} className="relative block aspect-square overflow-hidden rounded-control">
                <Media choice={{ ...choice, url: choice.postedUrl ?? choice.url }} />
                {index === MAX_SHOWN - 1 && media.length > MAX_SHOWN ? (
                  <span className="absolute inset-0 grid place-items-center bg-black/50 text-lg font-semibold text-white">
                    +{media.length - MAX_SHOWN}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        ) : null}
        {title ? <p className="font-semibold break-words">{title}</p> : null}
        <p className="text-xs break-all text-muted dark:text-bodydark">{form.linkPath}</p>
        {form.channel === 'facebook' ? null : (
          <p>
            {formatVnd(form.dailyBudgetVnd ?? 0)} mỗi ngày, tổng <strong>{formatVnd(totalVndOf(form))}</strong>
          </p>
        )}
      </div>
    </FormPageSection>
  );
};
