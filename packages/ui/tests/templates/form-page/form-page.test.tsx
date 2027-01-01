import { type SubmitEvent } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FormPage, FormPageSection } from '../../../src/templates/form-page/form-page';

describe('FormPage', () => {
  it('wraps content and sticky footer actions in a noValidate form when onSubmit is provided', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn((event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
    });

    const { container } = render(
      <FormPage
        breadcrumb={<nav aria-label="Breadcrumb">Sản phẩm / Thêm mới</nav>}
        title="Thêm sản phẩm mới"
        subtitle="Điền thông tin cơ bản, giá bán và tồn kho"
        actions={<button type="button">Nhân bản mẫu</button>}
        asideAriaLabel="Gợi ý nhập liệu"
        aside={<div>Kiểm tra SKU trước khi lưu</div>}
        statusText="Chưa lưu: Thông tin cơ bản"
        onSubmit={handleSubmit}
        footerActions={
          <>
            <button type="button">Hủy</button>
            <button type="submit">Lưu sản phẩm</button>
          </>
        }
      >
        <FormPageSection title="Thông tin cơ bản" description="Tên hiển thị và thương hiệu sản phẩm">
          <label htmlFor="product-name">Tên sản phẩm</label>
          <input id="product-name" defaultValue="MGEX Strike Freedom" />
        </FormPageSection>
      </FormPage>,
    );

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute('novalidate');

    expect(screen.getByRole('heading', { level: 1, name: 'Thêm sản phẩm mới' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Thông tin cơ bản' })).toBeInTheDocument();
    expect(screen.getByText('Tên hiển thị và thương hiệu sản phẩm')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Gợi ý nhập liệu' })).toHaveClass('lg:sticky');
    expect(screen.getByRole('status')).toHaveTextContent('Chưa lưu: Thông tin cơ bản');

    await user.click(screen.getByRole('button', { name: 'Lưu sản phẩm' }));
    expect(handleSubmit).toHaveBeenCalledTimes(1);
  });

  it('renders without a form element when onSubmit is omitted', () => {
    const { container } = render(
      <FormPage title="Chỉnh sửa sản phẩm" isSubmitting>
        <FormPageSection title="Giá bán">
          <div>Nội dung</div>
        </FormPageSection>
      </FormPage>,
    );

    expect(container.querySelector('form')).toBeNull();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="form-page-aside"]')).toBeNull();
    expect(container.querySelector('[data-slot="form-page-footer"]')).toBeNull();
  });
});
