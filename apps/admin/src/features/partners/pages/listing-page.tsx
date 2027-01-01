import { Button, DetailPage, FormPageSection, Icon, Image, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router';
import { MoneyLead } from '../../../components/display/money-lead';
import { Trail } from '../../../components/display/trail';
import { GuaranteeSection } from '../components/guarantee-section';
import { ListingModerationSection } from '../components/listing-moderation-section';
import {
  ASSEMBLY_LABELS,
  CONDITION_LABELS,
  LISTING_EVENT_LABELS,
  LISTING_STATUSES,
  loadListingDetail,
  PARTNER_STATUSES,
  partnerPath,
} from '../utils/partner';
import { recordId } from '../../../lib/api/record-id';

export const loader = ({ params }: LoaderFunctionArgs) => loadListingDetail(recordId(params.listingId));

export const Page = () => {
  const { listing, guarantee } = useLoaderData<typeof loader>();
  const { revalidate } = useRevalidator();

  const facts = [
    ['SKU', listing.sku],
    ['Thương hiệu', listing.brandName],
    ['Mã mẫu', listing.modelCode],
    ['Tỷ lệ', listing.scale ?? '—'],
    ['Loại hàng', CONDITION_LABELS[listing.condition]],
    ['Trạng thái lắp ráp', ASSEMBLY_LABELS[listing.assemblyState]],
    ['Tình trạng hộp', listing.boxCondition],
    ['Tồn kho', String(listing.stock)],
    ['Thời gian giao hàng', `${listing.dispatchDays} ngày`],
    ['Kích thước', listing.dimensions ?? '—'],
    ['Khối lượng', listing.weight ?? '—'],
  ] as const;

  const reload = async (): Promise<void> => {
    await revalidate();
  };

  return (
    <DetailPage
      key={`${listing.id}-${listing.version}`}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/partner-listings">
            <Icon name="chevron-left" size={16} />
            Hàng của đối tác
          </Link>
        </Button>
      }
      title={listing.name}
      status={
        <StatusBadge status={LISTING_STATUSES[listing.status].look} label={LISTING_STATUSES[listing.status].label} />
      }
      subtitle={`#${listing.id} · Phiên bản ${listing.version} · ${listing.sku}`}
      asideClassName="lg:static"
      aside={
        <>
          <MoneyLead
            name="Giá tin bán"
            label="Giá bán"
            amountVnd={listing.priceVnd}
            parts={[{ label: 'Tồn kho', value: listing.stock }]}
          />
          <ListingModerationSection
            key={listing.version}
            listing={listing}
            isGuaranteeHeld={guarantee.guarantees.some(({ heldVnd }) => heldVnd > 0)}
            onChanged={reload}
          />
          <GuaranteeSection listing={listing} detail={guarantee} onChanged={reload} />
        </>
      }
      asideAriaLabel="Kiểm duyệt và tiền đảm bảo"
    >
      <FormPageSection title="Người bán và thông tin mô hình">
        <p className="text-sm text-muted dark:text-bodydark">
          Đối tác:{' '}
          <Link to={partnerPath(listing.seller.partnerId)} className="font-medium text-ink underline dark:text-white">
            {listing.seller.account?.name ?? `Đối tác #${listing.seller.partnerId}`}
          </Link>
          {' · '}
          {PARTNER_STATUSES[listing.seller.status].label}
          {listing.seller.maxListingValueVnd > 0 ? (
            <>
              {' · Hạn mức '}
              <Money amountVnd={listing.seller.maxListingValueVnd} size="sm" />
            </>
          ) : null}
        </p>

        <dl className="facts">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="space-y-3 border-t border-ivory-line pt-4 text-sm dark:border-strokedark">
          <div>
            <p className="text-muted dark:text-bodydark">Mô tả sản phẩm</p>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{listing.description}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-muted dark:text-bodydark">Phụ kiện đi kèm</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere">
                {listing.includedAccessories.length > 0 ? listing.includedAccessories.join('\n') : 'Không khai báo'}
              </p>
            </div>
            <div>
              <p className="text-muted dark:text-bodydark">Khuyết điểm / Lưu ý</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere">
                {listing.defects.length > 0 ? listing.defects.join('\n') : 'Không khai báo'}
              </p>
            </div>
          </div>
        </div>
      </FormPageSection>

      <FormPageSection title="Ảnh thực tế">
        {listing.photos.length === 0 ? (
          <p className="text-sm text-muted dark:text-bodydark">Chưa có ảnh nào.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {listing.photos.map((photo) => (
              <a
                key={photo.id}
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group/photo block overflow-hidden rounded-2xl bg-mist-veil"
              >
                <Image
                  src={photo.url}
                  alt={photo.originalName}
                  fit="contain"
                  className="aspect-square w-full transition-[scale] duration-500 ease-mu group-hover/photo:scale-105"
                />
              </a>
            ))}
          </div>
        )}
      </FormPageSection>

      <FormPageSection title="Lịch sử tin đăng">
        {listing.events.length === 0 ? (
          <p className="text-sm text-muted dark:text-bodydark">Chưa có lịch sử tin đăng nào.</p>
        ) : (
          <Trail
            steps={[...listing.events].reverse().map(({ id, action, details, createdAt }) => ({
              ...{ key: String(id), at: createdAt, title: LISTING_EVENT_LABELS[action] ?? action },
              note: typeof details.reason === 'string' ? details.reason : undefined,
            }))}
            isNewestLast={false}
          />
        )}
      </FormPageSection>
    </DetailPage>
  );
};
