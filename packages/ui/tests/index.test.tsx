import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ADDRESS_MODES,
  AddressPicker,
  AdminLayout,
  AdminSidebar,
  AnnouncementTicker,
  Avatar,
  avatarVariants,
  Badge,
  badgeVariants,
  BANNER_TONES,
  BannerCarousel,
  BarChartCard,
  Breadcrumb,
  buildPaginationRange,
  Button,
  buttonVariants,
  Carousel,
  carouselVariants,
  CartLine,
  CHART_COLORS,
  CHART_FONT,
  ChartCard,
  Checkbox,
  checkboxVariants,
  CheckoutLayout,
  cn,
  COLOR_MODES,
  CommandMenu,
  computePercentChange,
  ConfirmDialog,
  ControlledFormField,
  DashboardGrid,
  DashboardGridItem,
  dashboardGridItemVariants,
  DataTable,
  DATE_TIME_INPUT_MODES,
  DateTimeInput,
  DEFAULT_ADDRESS_PICKER_LABELS,
  DEFAULT_IMAGE_FALLBACK_DATA_URI,
  DetailPage,
  Divider,
  dividerVariants,
  DONUT_CHART_TYPES,
  DonutChartCard,
  Drawer,
  drawerContentVariants,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  emptyStateVariants,
  FilterBar,
  filterAddressUnits,
  filterCommandItems,
  formatCompactCount,
  formatCompactVnd,
  formatDate,
  formatDateTime,
  formatDateTimeValue,
  formatIsoDateInTimeZone,
  formatMonthLabel,
  formatVnd,
  formatVnPhoneDisplay,
  FormField,
  FormPage,
  FormPageSection,
  getAvatarInitials,
  getOptimizedImageUrl,
  getVietnamClockParts,
  Icon,
  ICON_NAMES,
  ICON_PATHS,
  IconButton,
  iconButtonVariants,
  Image,
  imageVariants,
  Input,
  inputVariants,
  isValidVnPhone,
  LineChartCard,
  ListPage,
  Modal,
  modalContentVariants,
  Money,
  MoneyInput,
  moneyVariants,
  normalizeAreaName,
  normalizePhoneDigits,
  normalizeSearchText,
  normalizeWholeVnd,
  ORDER_FULFILLMENT_MODES,
  OrderSummary,
  Pagination,
  parseDateTimeValue,
  parseVndInput,
  PhoneInput,
  PriceTag,
  priceTagVariants,
  ProductCard,
  productCardVariants,
  ProductGallery,
  QuantityStepper,
  Rating,
  ratingVariants,
  resolveStatusTone,
  SearchBox,
  Select,
  selectTriggerVariants,
  SHOP_TIME_ZONE,
  SiteFooter,
  SiteHeader,
  Skeleton,
  skeletonVariants,
  SlidingShelf,
  Spinner,
  spinnerVariants,
  splitVnd,
  StatCard,
  statCardVariants,
  STATUS_KEYS,
  STATUS_TONE_MAP,
  StatusBadge,
  StoreLayout,
  stripAreaPrefix,
  Switch,
  switchVariants,
  Tabs,
  TabsContent,
  TabsList,
  tabsListVariants,
  TabsTrigger,
  tabsTriggerVariants,
  Textarea,
  textareaVariants,
  Timeline,
  timelineDotVariants,
  TOAST_TONES,
  ToastCard,
  ToastProvider,
  toastVariants,
  ToastViewport,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  UI_LOCALES,
  useColorMode,
  useCountdown,
  useDebouncedValue,
  useFormFieldIds,
  useLocalStorage,
  usePrefersReducedMotion,
  useToast,
} from '../src/index';

describe('@mu/ui root barrel exports', () => {
  it('re-exports lib, hooks, 15 atoms, 16 molecules, 18 organisms, and 7 templates without collisions', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(UI_LOCALES).toEqual(['vi', 'en']);
    expect(COLOR_MODES).toEqual(['light', 'dark']);
    expect(SHOP_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
    expect(DATE_TIME_INPUT_MODES).toEqual(['date', 'datetime']);
    expect(TOAST_TONES).toEqual(['info', 'success', 'warning', 'danger']);
    expect(ADDRESS_MODES).toEqual(['new', 'old']);
    expect(BANNER_TONES).toEqual(['light', 'sale']);
    expect(DONUT_CHART_TYPES).toEqual(['donut', 'pie']);
    expect(ORDER_FULFILLMENT_MODES).toEqual(['courier', 'pickup']);
    expect(CHART_COLORS.length).toBeGreaterThan(0);
    expect(CHART_FONT.length).toBeGreaterThan(0);
    expect(DEFAULT_ADDRESS_PICKER_LABELS.province.length).toBeGreaterThan(0);
    expect(STATUS_KEYS.length).toBe(Object.keys(STATUS_TONE_MAP).length);
    expect(normalizeWholeVnd(1500.4)).toBe(1500);
    expect(formatVnd(150000, 'en')).toBe('₫150,000');
    expect(splitVnd('150.000 ₫')).toEqual({ amount: '150.000', currency: '₫' });
    expect(formatCompactVnd(1500000, 'vi')).toBe('1,5 tr');
    expect(formatCompactCount(1200, 'en')).toBe('1.2k');
    expect(parseVndInput('150.000 ₫')).toBe(150000);
    expect(formatDate('2026-09-05T12:00:00Z')).toBe('05/09/2026');
    expect(formatDateTime('2026-09-05T12:00:00Z')).toContain('19:00');
    expect(formatIsoDateInTimeZone('2026-09-05T18:30:00Z')).toBe('2026-09-06');
    expect(formatMonthLabel('2026-09', 'vi')).toBe('T9/2026');
    expect(getVietnamClockParts(new Date('2026-09-05T12:00:00Z')).clock).toBe('19:00:00');
    expect(getAvatarInitials({ firstName: 'An', lastName: 'Nguyễn' })).toBe('NA');
    expect(getOptimizedImageUrl(null)).toBe(DEFAULT_IMAGE_FALLBACK_DATA_URI);
    expect(ICON_NAMES.length).toBe(Object.keys(ICON_PATHS).length);
    expect(normalizePhoneDigits('+84 912 345 678')).toBe('0912345678');
    expect(formatVnPhoneDisplay('0912345678')).toBe('0912 345 678');
    expect(isValidVnPhone('0912345678')).toBe(true);
    expect(buildPaginationRange(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(computePercentChange(120, 100)).toBe(20);
    expect(resolveStatusTone('DELIVERED')).toBe('success');
    expect(formatDateTimeValue(parseDateTimeValue('2026-12-25')!, 'date')).toBe('2026-12-25');
    expect(normalizeAreaName('Quận 1')).toBe('quan 1');
    expect(stripAreaPrefix('Quận 1')).toBe('1');
    expect(filterAddressUnits([{ code: '01', name: 'Quận 1' }], 'q1')).toHaveLength(1);
    expect(normalizeSearchText('Đơn hàng')).toBe('don hang');
    expect(filterCommandItems([{ key: 'orders', label: 'Đơn hàng', group: 'Bán hàng' }], 'don')).toHaveLength(1);

    for (const fn of [
      useColorMode,
      useCountdown,
      useDebouncedValue,
      useFormFieldIds,
      useLocalStorage,
      usePrefersReducedMotion,
      useToast,
      avatarVariants,
      badgeVariants,
      buttonVariants,
      carouselVariants,
      checkboxVariants,
      dashboardGridItemVariants,
      dividerVariants,
      drawerContentVariants,
      emptyStateVariants,
      iconButtonVariants,
      imageVariants,
      inputVariants,
      modalContentVariants,
      moneyVariants,
      priceTagVariants,
      productCardVariants,
      ratingVariants,
      selectTriggerVariants,
      skeletonVariants,
      spinnerVariants,
      statCardVariants,
      switchVariants,
      tabsListVariants,
      tabsTriggerVariants,
      textareaVariants,
      timelineDotVariants,
      toastVariants,
      AddressPicker,
      AdminLayout,
      AdminSidebar,
      AnnouncementTicker,
      BannerCarousel,
      BarChartCard,
      Carousel,
      CartLine,
      ChartCard,
      CheckoutLayout,
      CommandMenu,
      ConfirmDialog,
      ControlledFormField,
      DashboardGrid,
      DashboardGridItem,
      DataTable,
      DetailPage,
      DonutChartCard,
      Drawer,
      DropdownMenuCheckboxItem,
      DropdownMenuContent,
      DropdownMenuGroup,
      DropdownMenuItem,
      DropdownMenuLabel,
      DropdownMenuSeparator,
      DropdownMenuTrigger,
      EmptyState,
      FilterBar,
      FormPage,
      FormPageSection,
      LineChartCard,
      ListPage,
      Modal,
      OrderSummary,
      ProductCard,
      ProductGallery,
      SiteFooter,
      SiteHeader,
      SlidingShelf,
      StoreLayout,
      TabsContent,
      TabsList,
      TabsTrigger,
      Timeline,
      ToastCard,
      ToastViewport,
      TooltipContent,
      TooltipTrigger,
    ]) {
      expect(typeof fn).toBe('function');
    }
  });

  it('renders a composed storefront and workspace surface from the root barrel', () => {
    render(
      <ToastProvider>
        <TooltipProvider>
          <StoreLayout
            announcementBar={<AnnouncementTicker ariaLabel="Thông báo" items={[{ id: 'a', text: 'Chào mừng' }]} />}
            header={
              <SiteHeader
                brand={<a href="/">Brand</a>}
                navItems={[{ key: 'shop', label: 'Cửa hàng', href: '/shop', isActive: true }]}
                cartCount={2}
              />
            }
            footer={
              <SiteFooter
                brand={<span>Brand</span>}
                columns={[
                  { key: 'info', title: 'Thông tin', links: [{ key: 'about', label: 'Giới thiệu', href: '/about' }] },
                ]}
              />
            }
          >
            <ListPage
              title="Danh mục mẫu"
              breadcrumb={<Breadcrumb items={[{ label: 'Trang chủ', href: '/' }, { label: 'Sản phẩm' }]} />}
              filters={<FilterBar searchValue="" onSearchChange={() => undefined} />}
              pagination={<Pagination page={1} totalPages={3} onPageChange={() => undefined} />}
            >
              <Avatar firstName="An" lastName="Nguyễn" />
              <Badge tone="brand">Mới</Badge>
              <Button>Lưu</Button>
              <IconButton aria-label="Tìm kiếm">
                <Icon name="search" />
              </IconButton>
              <Input aria-label="Tên" />
              <Textarea aria-label="Ghi chú" />
              <Checkbox label="Đồng ý" />
              <Switch label="Thông báo" />
              <Select aria-label="Sắp xếp" options={[{ value: 'new', label: 'Mới nhất' }]} />
              <Divider />
              <Money amountVnd={1880000} isSplitCurrency />
              <Image src={null} alt="Hình mẫu" />
              <Skeleton shape="text" />
              <Spinner label="Đang xử lý" />
              <FormField label="Số tiền" htmlFor="barrel-amount">
                {(attrs) => <MoneyInput {...attrs} valueVnd={250000} onValueVndChange={() => undefined} />}
              </FormField>
              <SearchBox aria-label="Tìm kiếm sản phẩm" />
              <QuantityStepper value={2} onValueChange={() => undefined} decreaseLabel="Giảm" increaseLabel="Tăng" />
              <PhoneInput aria-label="Số điện thoại" value="0912345678" onValueChange={() => undefined} />
              <DateTimeInput aria-label="Ngày hẹn" defaultValue="2026-12-25" />
              <Tabs items={[{ value: 'overview', label: 'Tổng quan', content: <p>Nội dung tab</p> }]} />
              <DropdownMenu
                trigger={<Button variant="secondary">Menu</Button>}
                items={[{ id: 'edit', label: 'Chỉnh sửa' }]}
              />
              <Tooltip content="Thông tin thêm">
                <Button variant="ghost">Gợi ý</Button>
              </Tooltip>
              <Rating value={4.5} label="4.5 trên 5 sao" shouldShowValue reviewCount={128} />
              <PriceTag priceVnd={2000000} salePriceVnd={1600000} />
              <StatusBadge status="delivered" label="Đã giao" />
              <StatCard label="Doanh thu" amountVnd={12500000} changePercent={12.5} />
              <ProductCard product={{ id: 'p-1', name: 'RG Nu Gundam', priceVnd: 1200000 }} />
              <ProductGallery images={[{ id: 'g-1', src: 'https://example.com/kit.jpg' }]} productName="RG Nu Gundam" />
              <CartLine
                item={{
                  id: 'c-1',
                  name: 'RG Nu Gundam',
                  unitPriceVnd: 1200000,
                  lineTotalVnd: 1200000,
                  quantity: 1,
                }}
                onQuantityChange={() => undefined}
                onRemove={() => undefined}
              />
              <OrderSummary
                items={[{ id: 'o-1', name: 'RG Nu Gundam', quantity: 1 }]}
                itemCount={1}
                fulfillmentMode="courier"
                recipient="Nguyễn Văn A"
                address="12 Lê Lợi"
                shippingFeeVnd={30000}
                totalVnd={1230000}
                upfrontDueVnd={300000}
                remainingBalanceVnd={930000}
              />
              <Timeline items={[{ id: 't-1', title: 'Đã xác nhận', status: 'completed' }]} />
              <EmptyState title="Chưa có dữ liệu" iconName="box" />
              <DataTable
                data={[{ id: '1', name: 'Item 1' }]}
                rowKey={(row) => row.id}
                columns={[{ key: 'name', header: 'Name' }]}
              />
              <CommandMenu items={[{ key: 'home', label: 'Trang chủ', group: 'Chung' }]} />
              <ChartCard title="Biểu đồ" isEmpty>
                <div />
              </ChartCard>
              <AddressPicker value={{}} onChange={() => undefined} provinces={[]} wards={[]} />
              <Modal title="Hộp thoại">
                <p>Nội dung</p>
              </Modal>
              <Drawer title="Ngăn kéo">
                <p>Nội dung</p>
              </Drawer>
              <ConfirmDialog title="Xác nhận" onConfirm={() => undefined} />
              <CheckoutLayout summary={<div>Tóm tắt</div>}>
                <div>Biểu mẫu</div>
              </CheckoutLayout>
              <DetailPage title="Chi tiết đơn">
                <div>Nội dung chi tiết</div>
              </DetailPage>
              <FormPage title="Tạo sản phẩm">
                <FormPageSection title="Thông tin chung">
                  <div>Trường nhập</div>
                </FormPageSection>
              </FormPage>
              <DashboardGrid title="Tổng quan">
                <DashboardGridItem colSpan="half">
                  <div>Widget</div>
                </DashboardGridItem>
              </DashboardGrid>
              <AdminLayout
                sidebar={
                  <AdminSidebar
                    groups={[
                      {
                        key: 'g',
                        title: 'Quản trị',
                        items: [{ key: 'dash', label: 'Bảng điều khiển', href: '/admin' }],
                      },
                    ]}
                  />
                }
              >
                <div>Admin content</div>
              </AdminLayout>
            </ListPage>
          </StoreLayout>
        </TooltipProvider>
      </ToastProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Danh mục mẫu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument();
    expect(screen.getByText('1.880.000')).toBeInTheDocument();
    expect(screen.getByText('Nội dung tab')).toBeInTheDocument();
    expect(screen.getByText('Đã giao')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu')).toBeInTheDocument();
    expect(screen.getByText('Admin content')).toBeInTheDocument();
  });
});
