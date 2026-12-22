import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Avatar,
  avatarVariants,
  Badge,
  badgeVariants,
  Breadcrumb,
  buildPaginationRange,
  Button,
  buttonVariants,
  Checkbox,
  checkboxVariants,
  cn,
  COLOR_MODES,
  computePercentChange,
  ControlledFormField,
  DATE_TIME_INPUT_MODES,
  DateTimeInput,
  DEFAULT_IMAGE_FALLBACK_DATA_URI,
  Divider,
  dividerVariants,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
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
  Money,
  MoneyInput,
  moneyVariants,
  normalizePhoneDigits,
  normalizeWholeVnd,
  Pagination,
  parseDateTimeValue,
  parseVndInput,
  PhoneInput,
  PriceTag,
  priceTagVariants,
  QuantityStepper,
  Rating,
  ratingVariants,
  resolveStatusTone,
  SearchBox,
  Select,
  selectTriggerVariants,
  SHOP_TIME_ZONE,
  Skeleton,
  skeletonVariants,
  Spinner,
  spinnerVariants,
  splitVnd,
  StatCard,
  statCardVariants,
  STATUS_KEYS,
  STATUS_TONE_MAP,
  StatusBadge,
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
} from './index';

describe('@mu/ui root barrel exports', () => {
  it('re-exports lib helpers, hooks, all 15 atoms, and all 16 molecules without collisions', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(UI_LOCALES).toEqual(['vi', 'en']);
    expect(COLOR_MODES).toEqual(['light', 'dark']);
    expect(SHOP_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
    expect(DATE_TIME_INPUT_MODES).toEqual(['date', 'datetime']);
    expect(TOAST_TONES).toEqual(['info', 'success', 'warning', 'danger']);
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
      checkboxVariants,
      dividerVariants,
      iconButtonVariants,
      imageVariants,
      inputVariants,
      moneyVariants,
      priceTagVariants,
      ratingVariants,
      selectTriggerVariants,
      skeletonVariants,
      spinnerVariants,
      statCardVariants,
      switchVariants,
      tabsListVariants,
      tabsTriggerVariants,
      textareaVariants,
      toastVariants,
      ControlledFormField,
      DropdownMenuCheckboxItem,
      DropdownMenuContent,
      DropdownMenuGroup,
      DropdownMenuItem,
      DropdownMenuLabel,
      DropdownMenuSeparator,
      DropdownMenuTrigger,
      TabsContent,
      TabsList,
      TabsTrigger,
      ToastCard,
      ToastViewport,
      TooltipContent,
      TooltipTrigger,
    ]) {
      expect(typeof fn).toBe('function');
    }
  });

  it('renders a composed surface using atoms and molecules from the root barrel', () => {
    render(
      <ToastProvider>
        <TooltipProvider>
          <div>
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

            <Breadcrumb items={[{ label: 'Trang chủ', href: '/' }, { label: 'Sản phẩm' }]} />
            <FormField label="Số tiền" htmlFor="barrel-amount">
              {(attrs) => <MoneyInput {...attrs} valueVnd={250000} onValueVndChange={() => undefined} />}
            </FormField>
            <SearchBox aria-label="Tìm kiếm sản phẩm" />
            <QuantityStepper value={2} onValueChange={() => undefined} decreaseLabel="Giảm" increaseLabel="Tăng" />
            <PhoneInput aria-label="Số điện thoại" value="0912345678" onValueChange={() => undefined} />
            <DateTimeInput aria-label="Ngày hẹn" defaultValue="2026-12-25" />
            <Pagination page={2} totalPages={5} onPageChange={() => undefined} />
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
          </div>
        </TooltipProvider>
      </ToastProvider>,
    );

    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toBeInTheDocument();
    expect(screen.getByText('1.880.000')).toBeInTheDocument();
    expect(screen.getByText('Nội dung tab')).toBeInTheDocument();
    expect(screen.getByText('Đã giao')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu')).toBeInTheDocument();
  });
});
