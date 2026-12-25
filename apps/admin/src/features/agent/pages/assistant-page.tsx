import { FormPage, Switch, useToast } from '@mu/ui';
import { useState } from 'react';
import { type LoaderFunctionArgs, useLoaderData, useRevalidator, useSearchParams } from 'react-router';
import { MoneyField, TextField } from '../../../components/forms/fields';
import { loadSettings, settingOf, type Settings, type ValueOf } from '../utils/agent-settings';
import { AssistantOverview, loadOverview } from '../components/assistant-overview';
import { ReflexList } from '../components/reflex-list';
import { SettingForm } from '../components/setting-form';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const [settings, overview] = await Promise.all([loadSettings(), loadOverview(new URL(request.url).searchParams)]);
  return { ...settings, overview };
};

type Memory = ValueOf<'assistant.memory'>;

const KINDS: Readonly<Record<keyof Memory['categories'], { readonly label: string; readonly description?: string }>> = {
  orders: { label: 'Đơn hàng' },
  wishlist: { label: 'Sản phẩm yêu thích' },
  viewed: { label: 'Sản phẩm đã xem' },
  points: { label: 'Điểm thưởng' },
  addresses: { label: 'Địa chỉ nhận hàng' },
  reviews: { label: 'Đánh giá đã viết' },
  returns: { label: 'Yêu cầu đổi trả' },
  habits: { label: 'Thói quen mua', description: 'Dòng sản phẩm, tầm giá, tình trạng hay mua. Tính từ đơn hàng.' },
  preferences: { label: 'Sở thích khách nói ra', description: 'Ghi lại từ cuộc trò chuyện với trợ lý.' },
};

interface IFormProps {
  readonly settings: Settings;
  readonly onSaved: () => Promise<void>;
}

const BudgetForm = ({ settings, onSaved }: IFormProps) => {
  const { value: budget, version } = settingOf(settings, 'assistant.budget');
  const [isLimited, setIsLimited] = useState(budget.daily_vnd !== null);
  const [dailyVnd, setDailyVnd] = useState(budget.daily_vnd);
  const isMissing = isLimited && dailyVnd === null;
  return (
    <SettingForm
      title="Ngân sách mô hình AI"
      saveLabel="Lưu ngân sách"
      version={version}
      change={isMissing ? null : { key: 'assistant.budget', value: { daily_vnd: isLimited ? dailyVnd : null } }}
      onSaved={onSaved}
    >
      <Switch
        label="Giới hạn chi phí mỗi ngày"
        description="Khi hết ngân sách, trợ lý vẫn trả lời nhưng chỉ dùng mô hình nhỏ, và quản trị viên được báo."
        checked={isLimited}
        onCheckedChange={setIsLimited}
      />
      {isLimited ? (
        <MoneyField label="Tối đa mỗi ngày" isRequired valueVnd={dailyVnd} onValueVndChange={setDailyVnd} />
      ) : null}
    </SettingForm>
  );
};

const MemoryForm = ({ settings, onSaved }: IFormProps) => {
  const { value: memory, version } = settingOf(settings, 'assistant.memory');
  const [isOn, setIsOn] = useState(memory.enabled);
  const [categories, setCategories] = useState(memory.categories);
  const [isForgotten, setIsForgotten] = useState(memory.retention_days !== null);
  const [days, setDays] = useState(String(memory.retention_days ?? ''));
  const retentionDays = /^[1-9]\d*$/.test(days.trim()) ? Number(days) : null;
  const value: Memory = { enabled: isOn, retention_days: isForgotten ? retentionDays : null, categories };
  return (
    <SettingForm
      title="Trí nhớ về khách"
      saveLabel="Lưu trí nhớ"
      version={version}
      change={isForgotten && retentionDays === null ? null : { key: 'assistant.memory', value }}
      onSaved={onSaved}
    >
      <Switch
        label="Cho trợ lý biết về khách đã đăng nhập"
        description="Khi tắt, trợ lý trả lời mọi khách như người lạ, kể cả khi các mục dưới đây đang bật."
        checked={isOn}
        onCheckedChange={setIsOn}
      />
      <fieldset className="flex flex-col gap-4" disabled={!isOn}>
        <legend className="mb-3 text-sm font-medium">Trợ lý được dùng</legend>
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((kind) => (
          <Switch
            key={kind}
            {...KINDS[kind]}
            disabled={!isOn}
            checked={categories[kind]}
            onCheckedChange={(isUsed) => {
              setCategories({ ...categories, [kind]: isUsed });
            }}
          />
        ))}
      </fieldset>
      <Switch
        label="Tự xóa sau một thời gian"
        description="Khi tắt, sở thích đã ghi được giữ đến khi khách tự xóa."
        checked={isForgotten}
        onCheckedChange={setIsForgotten}
      />
      {isForgotten ? (
        <TextField label="Số ngày giữ" inputMode="numeric" isRequired value={days} onValueChange={setDays} />
      ) : null}
    </SettingForm>
  );
};

const ReflexForm = ({ settings, onSaved }: IFormProps) => {
  const { value: isSaved, version } = settingOf(settings, 'assistant.reflexes');
  const [isOn, setIsOn] = useState(isSaved);
  return (
    <SettingForm
      title="Học câu trả lời"
      saveLabel="Lưu cách học"
      version={version}
      change={{ key: 'assistant.reflexes', value: isOn }}
      onSaved={onSaved}
    >
      <Switch
        label="Cho trợ lý tự học và dùng câu trả lời đã học"
        description="Mỗi đêm, trợ lý tìm những câu nhiều khách hỏi mà mô hình luôn trả lời giống nhau, rồi tự trả lời với số liệu mới nhất. Khi tắt, trợ lý không học và không dùng câu nào."
        checked={isOn}
        onCheckedChange={setIsOn}
      />
    </SettingForm>
  );
};

/** What the shopping assistant does and costs, what it may know about a customer, and what it learned about a customer to answer. */
export const Page = () => {
  const { settings, overview } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const { notify } = useToast();
  const onSaved = async (): Promise<void> => {
    await revalidate();
    notify({ tone: 'success', title: 'Đã lưu cài đặt.' });
  };
  // A form starts again from what the server has once its setting was saved.
  const versionOf = (key: 'assistant.budget' | 'assistant.memory' | 'assistant.reflexes'): number =>
    settingOf(settings, key).version;
  return (
    <FormPage title="Trợ lý khách hàng">
      <AssistantOverview
        overview={overview}
        onDaysChange={(days) => {
          setSearch(days === null ? {} : { days: String(days) });
        }}
      />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ReflexForm key={`reflexes-${versionOf('assistant.reflexes')}`} settings={settings} onSaved={onSaved} />
        <ReflexList />
        <MemoryForm key={`memory-${versionOf('assistant.memory')}`} settings={settings} onSaved={onSaved} />
        <BudgetForm key={`budget-${versionOf('assistant.budget')}`} settings={settings} onSaved={onSaved} />
      </div>
    </FormPage>
  );
};
