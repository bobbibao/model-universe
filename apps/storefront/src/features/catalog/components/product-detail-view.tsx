import { Badge, Breadcrumb, Button, Divider, Icon, PriceTag, ProductGallery, Rating } from '@mu/ui';
import { isEnglish, localizePath, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { CONTACT, messengerWithText } from '@/lib/contact';
import { productConditionLabel } from '@/seo/metadata';
import type { IFakeProduct } from '../data';

export interface IProductDetailViewProps {
  readonly locale: Locale;
  readonly product: IFakeProduct;
}

export const ProductDetailView = ({ locale, product }: IProductDetailViewProps) => {
  const isEn = isEnglish(locale);
  const conditionText = productConditionLabel(product, locale);
  const description = isEn ? product.descriptionEn : product.descriptionVi;

  return (
    <div className="mu-wrap py-10">
      <Breadcrumb
        items={[
          { label: isEn ? 'Home' : 'Trang chủ', href: localizePath(locale, '/') },
          { label: isEn ? 'Store' : 'Cửa hàng', href: localizePath(locale, '/cua-hang') },
          { label: product.categoryName, href: localizePath(locale, `/cua-hang/${product.categorySlug}`) },
          { label: product.name },
        ]}
        className="mb-5"
      />

      <div className="grid grid-cols-1 gap-8 rounded-panel border border-ivory-line bg-surface p-6 shadow-mu-sm lg:grid-cols-2 lg:p-8">
        <ProductGallery
          productName={product.name}
          images={product.images.map((src, index) => ({
            src,
            alt: `${product.name} ${index + 1}`,
          }))}
          isSoldOut={product.stock <= 0}
        />

        <div className="flex flex-col gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={product.condition === 'new' ? 'brand' : 'gold'} appearance="soft">
                {conditionText}
              </Badge>
              <Badge tone="neutral" appearance="outline">
                {product.scale}
              </Badge>
              <Badge tone="navy" appearance="soft">
                {product.brandName}
              </Badge>
            </div>
            <h1 className="mt-3 text-title-lg font-semibold text-navy-950">{product.name}</h1>
            <div className="mt-2">
              <Rating
                value={product.rating}
                reviewCount={product.reviewCount}
                locale={locale}
                shouldShowValue
                label={
                  isEn
                    ? `Rated ${product.rating} out of 5 by ${product.reviewCount} buyers`
                    : `${product.rating} trên 5 sao từ ${product.reviewCount} người mua`
                }
              />
            </div>
          </div>

          <PriceTag
            priceVnd={product.priceVnd}
            salePriceVnd={product.salePriceVnd}
            memberPriceVnd={product.memberPriceVnd}
            discountPercent={product.discountPercent}
            locale={locale}
            size="detail"
            labels={
              isEn
                ? {
                    saleLabel: 'Sale price',
                    memberLabel: 'Member price',
                    listLabel: 'List',
                    saveLabel: (saved) => `Save ${saved}`,
                  }
                : {
                    saleLabel: 'Giá ưu đãi',
                    memberLabel: 'Giá thành viên',
                    listLabel: 'Giá gốc',
                    saveLabel: (saved) => `Tiết kiệm ${saved}`,
                  }
            }
          />

          <p className="text-sm leading-relaxed text-ink-muted">{description}</p>

          <Divider />

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted">{isEn ? 'Brand' : 'Hãng'}</dt>
              <dd className="font-medium text-ink">{product.brandName}</dd>
            </div>
            <div>
              <dt className="text-muted">{isEn ? 'Model code' : 'Mã sản phẩm'}</dt>
              <dd className="font-medium text-ink">{product.modelCode}</dd>
            </div>
            <div>
              <dt className="text-muted">{isEn ? 'Scale' : 'Tỷ lệ'}</dt>
              <dd className="font-medium text-ink">{product.scale}</dd>
            </div>
            <div>
              <dt className="text-muted">{isEn ? 'Condition' : 'Tình trạng'}</dt>
              <dd className="font-medium text-ink">{conditionText}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild variant="primary">
              <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
                <Icon name="phone" size={16} />
                {isEn ? 'Order via Zalo' : 'Đặt nhanh qua Zalo'}
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a
                href={messengerWithText(isEn ? `Inquiry about ${product.name}` : `Hỏi về: ${product.name}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {isEn ? 'Ask on Messenger' : 'Nhắn Messenger'}
              </a>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/cua-hang">{isEn ? 'Back to store' : 'Quay lại cửa hàng'}</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
