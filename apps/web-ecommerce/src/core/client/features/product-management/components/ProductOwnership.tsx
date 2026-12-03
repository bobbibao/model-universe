'use client';
import { useState } from 'react';
import Api from '@/core/client/api/Api';
// Customers can ask the shop to hold (deposit) only stock whose ownership staff have checked; until then the product
// page does not offer a hold. `verifiedAt` is when that was last recorded.
export default function ProductOwnership({ productId, verifiedAt }: { productId: number; verifiedAt?: string | null }) {
  const [busy, setBusy] = useState(false),
    [saved, setSaved] = useState<string | null>(verifiedAt ?? null);
  return (
    <details className="mt-4 rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold">
        Nhận cọc giữ hàng · {saved ? 'đang mở' : 'chưa mở'}
      </summary>
      <p className="mu-note mt-2">
        Khách chỉ đặt cọc giữ được mẫu đã kiểm tra nguồn hàng và quyền bán. Hàng còn cầm cố hoặc đang tranh chấp không
        được mở giữ hàng.
      </p>
      {saved ? (
        <p role="status" className="mt-3 text-sm">
          Đã xác minh lúc {new Date(saved).toLocaleString('vi-VN')}. Khách có thể đặt cọc giữ mẫu này.
        </p>
      ) : (
        <form
          className="mt-3 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              const response = await Api.post(`/admin/products/${productId}/verify-ownership`, {
                ownershipVerified: f.has('ownershipVerified'),
                reference: f.get('reference'),
              });
              setSaved(response.data?.verifiedAt ?? new Date().toISOString());
            } catch {
              /* The shared API displays the verified server error. */
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="mu-field">
            Căn cứ nguồn hàng / hồ sơ quyền sở hữu
            <input name="reference" required minLength={8} maxLength={1000} />
          </label>
          <label className="flex gap-2 text-sm">
            <input name="ownershipVerified" type="checkbox" required />
            Đã kiểm tra quyền sở hữu hợp lệ để bán và giữ hàng
          </label>
          <button type="submit" className="mu-button" disabled={busy}>
            Lưu xác minh quyền sở hữu
          </button>
        </form>
      )}
    </details>
  );
}
