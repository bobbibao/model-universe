import { Badge, Button, Icon } from '@mu/ui';

const BARS = [38, 62, 46, 78, 58, 70, 94] as const;

/** The parts that every page is made of, as the choices beside it leave them. Nothing here can be pressed. */
export const AppearancePreview = () => (
  <section
    inert
    aria-label="Xem thử"
    className="flex flex-col gap-4 rounded-mist bg-mist-card p-5 text-mist-ink sm:p-6"
  >
    <p className="text-sm text-mist-muted">Xem thử</p>
    <p className="text-xl font-semibold tracking-tight">Chào buổi sáng!</p>
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-control bg-mist-fill p-4">
        <p className="text-sm text-mist-muted">Đơn hàng</p>
        <p className="mt-2 text-2xl font-semibold tabular-nums">24</p>
      </div>
      <div className="rounded-control bg-night p-4 text-night-ink">
        <p className="text-sm text-night-muted">Chờ xử lý</p>
        <p className="mt-2 text-2xl font-semibold tabular-nums">3</p>
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      <Badge tone="success" hasDot>
        Đã giao
      </Badge>
      <Badge tone="warning" hasDot>
        Chờ xác nhận
      </Badge>
      <Badge tone="danger" hasDot>
        Gửi lỗi
      </Badge>
    </div>
    <div className="flex h-28 items-end gap-2 rounded-control bg-mist-fill p-4">
      {BARS.map((height, index) => (
        <span
          key={height}
          style={{ height: `${height}%` }}
          className={`flex-1 rounded-full ${index === BARS.length - 1 ? 'bg-lead' : 'bg-mist-haze'}`}
        />
      ))}
    </div>
    <div className="flex min-h-11 items-center gap-2.5 rounded-control border border-mist-line bg-mist-bright px-3.5 text-sm text-mist-muted">
      <Icon name="search" size={16} />
      Tìm mô hình, đơn hàng
    </div>
    <div className="flex flex-wrap gap-2.5">
      <Button size="sm">Lưu thay đổi</Button>
      <Button size="sm" variant="secondary">
        Hủy
      </Button>
    </div>
  </section>
);
