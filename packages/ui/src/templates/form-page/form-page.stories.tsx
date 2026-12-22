import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../atoms/button';
import { Input } from '../../atoms/input';
import { Textarea } from '../../atoms/textarea';
import { Breadcrumb } from '../../molecules/breadcrumb';
import { FormField } from '../../molecules/form-field';
import { MoneyInput } from '../../molecules/money-input';
import { FormPage, FormPageSection } from './form-page';

const meta = {
  title: 'Templates/FormPage',
  component: FormPage,
  tags: ['autodocs'],
} satisfies Meta<typeof FormPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ProductEditor: Story = {
  args: {
    breadcrumb: (
      <Breadcrumb
        items={[
          { label: 'Quản trị', href: '#admin' },
          { label: 'Sản phẩm', href: '#products' },
          { label: 'Thêm sản phẩm mới' },
        ]}
      />
    ),
    title: 'Thêm sản phẩm mới',
    subtitle: 'Hoàn thiện thông tin hiển thị cửa hàng, giá bán và tồn kho ban đầu.',
    statusText: 'Chưa lưu thay đổi ở Thông tin cơ bản',
    onSubmit: (event) => {
      event.preventDefault();
    },
    footerActions: (
      <>
        <Button variant="secondary" type="button">
          Thoát
        </Button>
        <Button variant="primary" type="submit">
          Lưu sản phẩm
        </Button>
      </>
    ),
    asideAriaLabel: 'Hướng dẫn nhập liệu',
    aside: (
      <section className="rounded-card border border-ivory-line bg-surface p-5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark">
        <h2 className="text-sm font-semibold text-ink dark:text-white">Lưu ý trước khi đăng bán</h2>
        <ul className="mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-ink-muted dark:text-bodydark">
          <li>Đặt tên gồm dòng mô hình, tỷ lệ và tên phiên bản để khách dễ tìm kiếm.</li>
          <li>Giá bán thành viên nên được kiểm tra đối chiếu với giá vốn nhập kho.</li>
          <li>Ảnh đại diện rõ hộp và tem chính hãng giúp tăng tỷ lệ chuyển đổi.</li>
        </ul>
      </section>
    ),
    children: (
      <>
        <FormPageSection
          title="Thông tin cơ bản"
          description="Tên sản phẩm, thương hiệu và mô tả ngắn hiển thị trên cửa hàng."
        >
          <FormField label="Tên sản phẩm" isRequired>
            {(attrs) => <Input {...attrs} placeholder="Ví dụ: MGEX 1/100 Strike Freedom Gundam" />}
          </FormField>
          <FormField label="Mô tả chi tiết">
            {(attrs) => <Textarea {...attrs} rows={4} placeholder="Mô tả tình trạng hộp, phụ kiện đi kèm..." />}
          </FormField>
        </FormPageSection>

        <FormPageSection title="Giá bán & tồn kho" description="Đơn vị tính bằng VND, số nguyên dương.">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Giá bán" isRequired>
              {(attrs) => <MoneyInput {...attrs} valueVnd={3650000} onValueVndChange={() => undefined} />}
            </FormField>
            <FormField label="Số lượng tồn kho" isRequired>
              {(attrs) => <Input {...attrs} type="number" min={0} defaultValue={5} />}
            </FormField>
          </div>
        </FormPageSection>
      </>
    ),
  },
};
