import { Button, FormPage, FormPageSection, useToast } from '@mu/ui';
import { useLoaderData, useRevalidator } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useWrite } from '../../../hooks/use-write';
import { CartonsSection } from '../components/cartons-section';
import { OriginForm } from '../components/origin-form';
import { PackingForm } from '../components/packing-form';
import { type DeliverySetup, loadSetup, registerWebhook } from '../utils/setup';
import { ShowroomForm } from '../components/showroom-form';

export const loader = () => loadSetup();

const statusText = ({ isEnabled, mode }: DeliverySetup['carrier']): string => {
  if (!isEnabled) return 'Chưa nối SuperAI: phí là ước tính và vận đơn chỉ là mô phỏng.';
  return mode === 'live'
    ? 'Đã nối SuperAI. Vận đơn được tạo thật và hãng tới kho lấy hàng.'
    : 'Đã nối SuperAI để tính phí. Vận đơn vẫn là mô phỏng.';
};

const Webhook = ({ isRegistered, onChanged }: { isRegistered: boolean; onChanged: () => Promise<void> }) => {
  const { notify } = useToast();
  const { write, isBusy, problem } = useWrite();
  const register = async (): Promise<void> => {
    await write(async () => {
      await registerWebhook();
      await onChanged();
      notify({ tone: 'success', title: 'Đã đăng ký với SuperAI.' });
    });
  };
  return (
    <FormPageSection
      title="Cập nhật trạng thái từ SuperAI"
      description="SuperAI báo mỗi thay đổi của vận đơn về máy chủ này. Chỉ áp dụng cho vận đơn tạo sau khi đăng ký."
    >
      <p className="text-sm">{isRegistered ? 'Đã đăng ký.' : 'Chưa đăng ký với địa chỉ của máy chủ này.'}</p>
      {problem ? <Alert>{problem}</Alert> : null}
      <Button variant="secondary" isLoading={isBusy} onClick={() => void register()}>
        {isRegistered ? 'Đăng ký lại' : 'Đăng ký với SuperAI'}
      </Button>
    </FormPageSection>
  );
};

/** Each part saves by itself, and starts again from the server once it is saved. */
export const Page = () => {
  const setup = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();
  const { origin, showroom, packing, cartons, carrier } = setup;
  return (
    <FormPage
      title="Cài đặt giao hàng"
      contentClassName="space-y-4"
      banner={<Alert tone={carrier.isEnabled ? 'info' : 'warning'}>{statusText(carrier)}</Alert>}
    >
      <OriginForm key={`origin ${JSON.stringify(origin)}`} setup={setup} onSaved={revalidate} />
      <ShowroomForm key={`showroom ${JSON.stringify(showroom)}`} showroom={showroom} onSaved={revalidate} />
      <PackingForm key={`packing ${JSON.stringify(packing)}`} packing={packing} onSaved={revalidate} />
      <CartonsSection cartons={cartons} onSaved={revalidate} />
      {carrier.isEnabled ? <Webhook isRegistered={carrier.isWebhookRegistered} onChanged={revalidate} /> : null}
    </FormPage>
  );
};
