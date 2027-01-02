import { Arrive, arrivingRow, Button, cn, FormPageSection, Icon, ListPage, PillChoice, Switch, useToast } from '@mu/ui';
import type { ReactNode } from 'react';
import { revealTheme } from '../utils/reveal';
import { AppearancePreview } from '../components/appearance-preview';
import { changeAppearance, DEFAULT_APPEARANCE, type IAppearance, ROUNDNESS, useAppearance } from '../utils/appearance';

interface IChoice<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
}

const THEMES: readonly IChoice<IAppearance['theme']>[] = [
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
  { value: 'system', label: 'Theo máy' },
];
const TEXT_SIZES: readonly IChoice<IAppearance['textSize']>[] = [
  { value: 'small', label: 'Nhỏ' },
  { value: 'normal', label: 'Vừa' },
  { value: 'large', label: 'Lớn' },
  { value: 'huge', label: 'Rất lớn' },
];
const DENSITIES: readonly IChoice<IAppearance['density']>[] = [
  { value: 'roomy', label: 'Thoáng' },
  { value: 'compact', label: 'Gọn' },
];
const MOTIONS: readonly IChoice<IAppearance['motion']>[] = [
  { value: 'full', label: 'Đầy đủ' },
  { value: 'calm', label: 'Nhẹ' },
];
const REMINDERS: readonly IChoice<IAppearance['remindAfter']>[] = [
  { value: 'off', label: 'Không' },
  { value: '5', label: '5 phút' },
  { value: '10', label: '10 phút' },
  { value: '30', label: '30 phút' },
];
/** The two colours of a palette as the stylesheet makes them: what leads, and the blue, green or brown beside it. */
const PALETTES: readonly (IChoice<IAppearance['palette']> & { readonly lead: string; readonly beside: string })[] = [
  { value: 'mist', label: 'Xanh sương', lead: '#0a1015', beside: '#7fabc6' },
  { value: 'moss', label: 'Xanh rêu', lead: 'oklch(36% 0.063 165)', beside: 'oklch(71% 0.063 165)' },
  { value: 'dusk', label: 'Tím khói', lead: 'oklch(36% 0.063 292)', beside: 'oklch(71% 0.063 292)' },
  { value: 'clay', label: 'Đất nung', lead: 'oklch(36% 0.066 48)', beside: 'oklch(71% 0.066 48)' },
  { value: 'graphite', label: 'Than chì', lead: 'oklch(36% 0.011 240)', beside: 'oklch(71% 0.011 240)' },
];

interface IRowProps {
  readonly title: string;
  readonly hint?: string;
  readonly index: number;
  readonly children: ReactNode;
}

const Row = ({ title, hint, index, children }: IRowProps) => {
  const entry = arrivingRow(index);
  return (
    <div
      style={entry.style}
      className={cn(
        'grid items-center gap-x-6 gap-y-2.5 border-t border-mist-line py-4 first:border-t-0 first:pt-0 last:pb-0 sm:grid-cols-[minmax(8rem,11rem)_minmax(0,1fr)]',
        entry.className,
      )}
    >
      <div>
        <p className="text-sm font-medium">{title}</p>
        {hint ? <p className="mt-0.5 text-xs text-mist-muted">{hint}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
};

/** What each person chooses for their own eyes, ears and screen. */
export const Page = () => {
  const appearance = useAppearance();
  const { notify } = useToast();
  const choose = <TKey extends 'theme' | 'textSize' | 'density' | 'motion' | 'remindAfter'>(
    key: TKey,
    label: string,
    choices: readonly IChoice<IAppearance[TKey]>[],
    pick: (value: IAppearance[TKey], button: Element) => void = (value) => {
      changeAppearance({ [key]: value });
    },
  ) => (
    <PillChoice
      isFramed
      label={label}
      options={choices.map((choice) => ({ ...choice, isPressed: choice.value === appearance[key] }))}
      onPick={pick}
    />
  );
  const isAsDesigned = JSON.stringify(appearance) === JSON.stringify(DEFAULT_APPEARANCE);

  return (
    <ListPage
      title="Giao diện"
      subtitle="Lựa chọn chỉ áp dụng trên trình duyệt này, không đổi màn hình của người khác."
      actions={
        <Button
          size="sm"
          variant="secondary"
          disabled={isAsDesigned}
          leadingIcon={<Icon name="refresh" size={16} />}
          onClick={() => {
            changeAppearance(DEFAULT_APPEARANCE);
            notify({ tone: 'success', title: 'Đã về giao diện ban đầu.' });
          }}
        >
          Về mặc định
        </Button>
      }
    >
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)]">
        <div className="space-y-5">
          <Arrive from="left">
            <FormPageSection look="mist" title="Màu sắc và bố cục">
              <div>
                <Row index={0} title="Nền">
                  {choose('theme', 'Nền', THEMES, revealTheme)}
                </Row>
                <Row index={1} title="Bảng màu" hint="Độ tương phản của chữ giữ nguyên.">
                  <div role="group" aria-label="Bảng màu" className="flex flex-wrap gap-2">
                    {PALETTES.map(({ value, label, lead, beside }) => {
                      const isPressed = value === appearance.palette;
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={isPressed}
                          onClick={() => {
                            changeAppearance({ palette: value });
                          }}
                          className={cn(
                            'inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border py-1 pr-4 pl-2 text-sm font-medium transition-[background-color,border-color,scale] duration-200 ease-mu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink active:scale-96',
                            isPressed
                              ? 'border-mist-ink bg-mist-bright'
                              : 'border-transparent bg-mist-fill hover:bg-mist-deep',
                          )}
                        >
                          <span aria-hidden="true" className="flex">
                            <span
                              className="size-6 rounded-full border-2 border-mist-card"
                              style={{ background: lead }}
                            />
                            <span
                              className="-ml-2.5 size-6 rounded-full border-2 border-mist-card"
                              style={{ background: beside }}
                            />
                          </span>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </Row>
                <Row index={2} title="Cỡ chữ">
                  {choose('textSize', 'Cỡ chữ', TEXT_SIZES)}
                </Row>
                <Row index={3} title="Độ bo góc">
                  <div className="flex items-center gap-4">
                    <input
                      type="range"
                      aria-label="Độ bo góc"
                      aria-valuetext={`${appearance.roundness}%`}
                      {...ROUNDNESS}
                      value={appearance.roundness}
                      onChange={(event) => {
                        changeAppearance({ roundness: Number(event.target.value) });
                      }}
                      className="h-11 min-w-0 flex-1 cursor-pointer accent-brand"
                    />
                    <span className="w-16 rounded-full bg-mist-fill py-1.5 text-center text-sm font-medium tabular-nums">
                      {appearance.roundness}%
                    </span>
                  </div>
                </Row>
                <Row index={4} title="Khoảng cách" hint="Gọn thì mỗi trang danh sách hiện nhiều dòng hơn.">
                  {choose('density', 'Khoảng cách', DENSITIES)}
                </Row>
                <Row index={5} title="Chuyển động" hint="Máy đang giảm chuyển động thì luôn là Nhẹ.">
                  {choose('motion', 'Chuyển động', MOTIONS)}
                </Row>
              </div>
            </FormPageSection>
          </Arrive>
          <Arrive from="left" order={2}>
            <FormPageSection look="mist" title="Báo tin trên máy này">
              <div className="flex flex-col gap-2">
                <Switch
                  label="Thẻ báo ở góc màn hình"
                  description="Hiện khi có đơn mới hoặc cảnh báo mới. Chuông vẫn đếm khi tắt."
                  checked={appearance.hasAlertCards}
                  onCheckedChange={(hasAlertCards) => {
                    changeAppearance({ hasAlertCards });
                  }}
                />
                <Switch
                  label="Tiếng báo đơn mới"
                  description="Một tiếng ngắn cho mỗi đơn vừa đặt."
                  checked={appearance.hasOrderSound}
                  onCheckedChange={(hasOrderSound) => {
                    changeAppearance({ hasOrderSound });
                  }}
                />
              </div>
              <div className="mt-4 border-t border-mist-line pt-4">
                <Row
                  index={0}
                  title="Nhắc lại sau"
                  hint="Thẻ và tiếng báo lặp lại cho đến khi bạn mở đơn, xem ở chuông hoặc đóng thẻ."
                >
                  {choose('remindAfter', 'Nhắc lại sau', REMINDERS)}
                </Row>
              </div>
            </FormPageSection>
          </Arrive>
        </div>
        <Arrive from="right" order={1} className="xl:sticky xl:top-0">
          <AppearancePreview />
        </Arrive>
      </div>
    </ListPage>
  );
};
