import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Avatar,
  avatarVariants,
  Badge,
  badgeVariants,
  Button,
  buttonVariants,
  Checkbox,
  checkboxVariants,
  cn,
  COLOR_MODES,
  DEFAULT_IMAGE_FALLBACK_DATA_URI,
  Divider,
  dividerVariants,
  formatCompactCount,
  formatCompactVnd,
  formatDate,
  formatDateTime,
  formatIsoDateInTimeZone,
  formatMonthLabel,
  formatVnd,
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
  Money,
  moneyVariants,
  normalizeWholeVnd,
  parseVndInput,
  Select,
  selectTriggerVariants,
  SHOP_TIME_ZONE,
  Skeleton,
  skeletonVariants,
  Spinner,
  spinnerVariants,
  splitVnd,
  Switch,
  switchVariants,
  Textarea,
  textareaVariants,
  UI_LOCALES,
  useColorMode,
  useCountdown,
  useDebouncedValue,
  useLocalStorage,
  usePrefersReducedMotion,
} from './index';

describe('@mu/ui root barrel exports', () => {
  it('re-exports lib helpers, hooks, and all 15 Wave 1 atoms without collisions', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(UI_LOCALES).toEqual(['vi', 'en']);
    expect(COLOR_MODES).toEqual(['light', 'dark']);
    expect(SHOP_TIME_ZONE).toBe('Asia/Ho_Chi_Minh');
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

    for (const fn of [
      useColorMode,
      useCountdown,
      useDebouncedValue,
      useLocalStorage,
      usePrefersReducedMotion,
      avatarVariants,
      badgeVariants,
      buttonVariants,
      checkboxVariants,
      dividerVariants,
      iconButtonVariants,
      imageVariants,
      inputVariants,
      moneyVariants,
      selectTriggerVariants,
      skeletonVariants,
      spinnerVariants,
      switchVariants,
      textareaVariants,
    ]) {
      expect(typeof fn).toBe('function');
    }
  });

  it('renders a composed surface using atoms from the root barrel', () => {
    render(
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
      </div>,
    );

    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toBeInTheDocument();
    expect(screen.getByText('1.880.000')).toBeInTheDocument();
  });
});
