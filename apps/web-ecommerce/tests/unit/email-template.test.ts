import {
  inferTone,
  renderOrderConfirmationEmail,
  renderOrderCancelledEmail,
  renderAdminAlertEmail,
  renderRestockAlertEmail,
} from '../../src/core/server/services/mail/EmailTemplate';

describe('email template', () => {
  it('reads the status tone from the badge and title', () => {
    expect(inferTone('Đơn hàng mới Đặt hàng thành công')).toBe('success');
    expect(inferTone('Yêu cầu huỷ đơn chưa được chấp thuận')).toBe('danger');
    expect(inferTone('Mã ưu đãi của bạn sắp hết hạn')).toBe('warning');
    expect(inferTone('Đang vận chuyển')).toBe('info');
    expect(inferTone('Bảo mật tài khoản Xác thực tài khoản')).toBe('brand');
  });

  it('shows the logo, the success colour and the money of an order with a deposit', () => {
    process.env.SHOP_PUBLIC_URL = 'https://modeluniverse.vn';
    const html = renderOrderConfirmationEmail({
      orderId: 957,
      orderCode: 'MU957',
      customerName: 'An',
      totalVnd: 3_600_000,
      paymentMethod: 'Nhận trực tiếp tại showroom',
      shippingAddress: '730/126 Đ. Lê Đức Thọ',
      items: [{ name: 'Kit', quantity: 2, unitPrice: 2_000_000 }],
      orderUrl: 'https://modeluniverse.vn/vi/user-profile?section=orders',
      money: { subtotalVnd: 4_000_000, discountVnd: 400_000, paidVnd: 360_000 },
    });
    expect(html).toContain('https://modeluniverse.vn/brand/email-logo.png');
    expect(html).toContain('#1f9d55');
    expect(html).toContain('−400.000&nbsp;₫');
    expect(html).toContain('Đã nhận cọc 360.000&nbsp;₫');
    expect(html).toContain('3.240.000&nbsp;₫');
  });

  it('marks a cancelled order red', () => {
    const html = renderOrderCancelledEmail({
      orderCode: 'MU9',
      reasonText: 'x',
      feeVnd: 0,
      refundVnd: 0,
      prepaidVnd: 0,
    });
    expect(html).toContain('#dc2626');
  });

  it('escapes what customers typed in a staff alert and only lets a link to the shop become its button', () => {
    process.env.SHOP_PUBLIC_URL = 'https://modeluniverse.vn';
    const html = renderAdminAlertEmail({
      title: 'Liên hệ mới <b>gấp</b>',
      content: [
        'Từ <img src=x onerror=alert(1)>. Đăng nhập quản trị để xem và phản hồi.',
        'Mô hình: <a href="https://evil.example/pay">Bấm vào đây</a>',
        'Mở trang thanh toán https://evil.example/login',
        'Mở đơn https://modeluniverse.vn/vi/admin/orders/12',
      ].join('\n'),
    });
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<a href="https://evil.example');
    expect(html).not.toContain('href="https://evil.example');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Liên hệ mới &lt;b&gt;gấp&lt;/b&gt;');
    expect(html).toContain('href="https://modeluniverse.vn/vi/admin/orders/12"');
  });
});

describe('renderRestockAlertEmail', () => {
  it('escapes the product name and gives an uploaded image its full address', () => {
    const html = renderRestockAlertEmail({
      productName: 'HG <script>x</script>',
      stock: 2,
      productUrl: 'https://shop.example/vi/san-pham/1',
      imageUrl: '/uploads/products/a.png',
    });
    expect(html).toContain('HG &lt;script&gt;x&lt;/script&gt;');
    expect(html).not.toContain('<script>x');
    expect(html).toMatch(/<img src="https?:\/\/[^"]+\/uploads\/products\/a\.png"/);
  });

  it('leaves out an image whose address is not a web address', () => {
    const html = renderRestockAlertEmail({
      productName: 'HG',
      stock: 1,
      productUrl: 'https://shop.example/vi/san-pham/1',
      imageUrl: 'javascript:alert(1)',
    });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('width="96" style="display: block; width: 96px; border-radius: 8px;"');
  });
});
