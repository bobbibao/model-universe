// Typed fake catalog data used until the server's public catalog API is connected.
// Every price is a whole VND integer; every slug and category matches today's storefront URL patterns.

export interface IFakeCategory {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly descriptionVi: string;
  readonly descriptionEn: string;
  readonly productCount: number;
  readonly isPublic: boolean;
}

type FakeProductCondition = 'new' | 'preowned' | 'incomplete' | 'defective';
type FakeAssemblyState = 'unassembled' | 'partially_assembled' | 'assembled' | 'painted';

export interface IFakeProduct {
  readonly id: number;
  readonly uuid: string;
  readonly slug: string;
  readonly name: string;
  readonly sku: string;
  readonly modelCode: string;
  readonly brandName: string;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly scale: string;
  readonly condition: FakeProductCondition;
  readonly conditionPercent?: number | undefined;
  readonly assemblyState?: FakeAssemblyState | undefined;
  readonly priceVnd: number;
  readonly salePriceVnd?: number | undefined;
  readonly memberPriceVnd?: number | undefined;
  readonly discountPercent?: number | undefined;
  readonly stock: number;
  readonly soldCount: number;
  readonly rating: number;
  readonly reviewCount: number;
  readonly isFreeShipping: boolean;
  readonly imageUrl: string;
  readonly images: readonly string[];
  readonly descriptionVi: string;
  readonly descriptionEn: string;
  readonly updatedAt: string;
  readonly createdAt: string;
  readonly modelFamilyId?: number | null | undefined;
  readonly partnerId?: number | null | undefined;
}

const FAKE_CATEGORIES: readonly IFakeCategory[] = [
  {
    id: 1,
    slug: 'mo-hinh-gunpla',
    name: 'Mô hình Gunpla',
    descriptionVi:
      'Mua mô hình Gunpla Bandai HG, RG, MG, PG New & 2hand tại Model Universe: tình trạng rõ ràng, đóng gói kỹ, ship COD toàn quốc.',
    descriptionEn:
      'Shop Bandai HG, RG, MG and PG Gunpla model kits at Model Universe: clear condition notes, careful packing and COD shipping across Vietnam.',
    productCount: 42,
    isPublic: true,
  },
  {
    id: 2,
    slug: 'mo-hinh-motor-nuclear',
    name: 'Mô hình Motor Nuclear',
    descriptionVi:
      'Mua mô hình Motor Nuclear MNP và MNQ khung hợp kim New & 2hand tại Model Universe: mã chuẩn, kiểm tra đủ phụ kiện, ship COD toàn quốc.',
    descriptionEn:
      'Shop Motor Nuclear MNP and MNQ alloy-frame mecha kits at Model Universe with clear condition notes and nationwide COD delivery.',
    productCount: 18,
    isPublic: true,
  },
  {
    id: 3,
    slug: 'mo-hinh-cangdao',
    name: 'Mô hình CangDao',
    descriptionVi:
      'Mua mô hình CangDao dòng tứ linh, thiết kế gốc New & 2hand tại Model Universe: tình trạng ghi rõ từng món, giao COD toàn quốc.',
    descriptionEn:
      'Shop CangDao original mecha model kits (new and pre-owned) at Model Universe with honest condition notes and Vietnam-wide COD.',
    productCount: 11,
    isPublic: true,
  },
  {
    id: 4,
    slug: 'mo-hinh-moshow',
    name: 'Mô hình Moshow',
    descriptionVi:
      'Mua mô hình Moshow Toys dòng Progenitor Effect New & 2hand tại Model Universe: kiểm tra khớp kỹ, đóng gói chống sốc, ship toàn quốc.',
    descriptionEn:
      'Shop Moshow Toys Progenitor Effect alloy mecha figures (new and pre-owned) at Model Universe with careful packing across Vietnam.',
    productCount: 9,
    isPublic: true,
  },
] as const;

const FAKE_PRODUCTS: readonly IFakeProduct[] = [
  {
    id: 101,
    uuid: '00000000-0000-4000-8000-000000000101',
    slug: 'motor-nuclear-mnp-xh03-ao-bing',
    name: 'Motor Nuclear MNP-XH03 Ao Bing',
    sku: 'MU-MNP-XH03',
    modelCode: 'MNP-XH03',
    brandName: 'Motor Nuclear',
    categorySlug: 'mo-hinh-motor-nuclear',
    categoryName: 'Mô hình Motor Nuclear',
    scale: '1/100',
    condition: 'new',
    assemblyState: 'unassembled',
    priceVnd: 1_450_000,
    salePriceVnd: 1_290_000,
    discountPercent: 11,
    stock: 6,
    soldCount: 84,
    rating: 4.9,
    reviewCount: 28,
    isFreeShipping: true,
    imageUrl: '/images/store/og-cover.jpg',
    images: ['/images/store/og-cover.jpg'],
    descriptionVi:
      'Motor Nuclear MNP-XH03 Ngao Bính tỷ lệ 1/100 nguyên seal, kèm khung xương hợp kim và rồng xanh dài tạo dáng trưng bày nổi bật.',
    descriptionEn:
      'Brand-new 1/100 Motor Nuclear MNP-XH03 Ao Bing with pre-assembled alloy inner frame and articulated azure dragon effect unit.',
    updatedAt: '2026-12-10T08:00:00Z',
    createdAt: '2026-10-01T08:00:00Z',
    modelFamilyId: 10,
    partnerId: null,
  },
  {
    id: 102,
    uuid: '00000000-0000-4000-8000-000000000102',
    slug: 'bandai-mg-sazabi-ver-ka',
    name: 'Bandai MG MSN-04 Sazabi Ver.Ka',
    sku: 'MU-MG-SAZABI',
    modelCode: 'MSN-04',
    brandName: 'Bandai',
    categorySlug: 'mo-hinh-gunpla',
    categoryName: 'Mô hình Gunpla',
    scale: '1/100',
    condition: 'new',
    assemblyState: 'unassembled',
    priceVnd: 2_350_000,
    memberPriceVnd: 2_115_000,
    stock: 3,
    soldCount: 62,
    rating: 4.9,
    reviewCount: 19,
    isFreeShipping: true,
    imageUrl: '/images/store/og-cover.jpg',
    images: ['/images/store/og-cover.jpg'],
    descriptionVi:
      'Bandai Master Grade 1/100 MSN-04 Sazabi Ver.Ka nguyên hộp mới, chi tiết giáp mở toàn thân và bộ vũ khí đầy đủ.',
    descriptionEn:
      'Sealed Bandai Master Grade 1/100 MSN-04 Sazabi Ver.Ka featuring open-hatch armor gimmicks and full arsenal.',
    updatedAt: '2026-12-12T08:00:00Z',
    createdAt: '2026-10-05T08:00:00Z',
    modelFamilyId: 11,
    partnerId: null,
  },
  {
    id: 103,
    uuid: '00000000-0000-4000-8000-000000000103',
    slug: 'cangdao-cd-08-scorpion-musha',
    name: 'CangDao CD-08 Scorpion Musha',
    sku: 'MU-CD-08',
    modelCode: 'CD-08',
    brandName: 'CangDao',
    categorySlug: 'mo-hinh-cangdao',
    categoryName: 'Mô hình CangDao',
    scale: '1/72',
    condition: 'preowned',
    conditionPercent: 95,
    assemblyState: 'assembled',
    priceVnd: 2_600_000,
    salePriceVnd: 2_150_000,
    discountPercent: 17,
    stock: 1,
    soldCount: 14,
    rating: 4.8,
    reviewCount: 7,
    isFreeShipping: true,
    imageUrl: '/images/store/og-cover.jpg',
    images: ['/images/store/og-cover.jpg'],
    descriptionVi:
      'CangDao CD-08 tỷ lệ 1/72 hàng 2hand 95%, đã trưng bày trong tủ kính, khớp cứng, còn hộp và đầy đủ phụ kiện vũ khí.',
    descriptionEn:
      'Pre-owned 95% CangDao CD-08 1/72 displayed in glass cabinet, tight joints, original box and accessories included.',
    updatedAt: '2026-12-15T08:00:00Z',
    createdAt: '2026-10-12T08:00:00Z',
    modelFamilyId: 12,
    partnerId: null,
  },
  {
    id: 104,
    uuid: '00000000-0000-4000-8000-000000000104',
    slug: 'bandai-rg-rx-93-nu-gundam',
    name: 'Bandai RG RX-93 Nu Gundam',
    sku: 'MU-RG-NU',
    modelCode: 'RX-93',
    brandName: 'Bandai',
    categorySlug: 'mo-hinh-gunpla',
    categoryName: 'Mô hình Gunpla',
    scale: '1/144',
    condition: 'new',
    assemblyState: 'unassembled',
    priceVnd: 980_000,
    memberPriceVnd: 882_000,
    stock: 9,
    soldCount: 135,
    rating: 5.0,
    reviewCount: 41,
    isFreeShipping: true,
    imageUrl: '/images/store/og-cover.jpg',
    images: ['/images/store/og-cover.jpg'],
    descriptionVi:
      'Bandai Real Grade 1/144 RX-93 Nu Gundam chính hãng, bộ Fin Funnel linh hoạt, dễ tạo dáng và là mẫu RG được ưa chuộng nhất.',
    descriptionEn:
      'Authentic Bandai Real Grade 1/144 RX-93 Nu Gundam with articulated Fin Funnels and crisp multi-tone armor separation.',
    updatedAt: '2026-12-18T08:00:00Z',
    createdAt: '2026-10-15T08:00:00Z',
    modelFamilyId: 13,
    partnerId: null,
  },
  {
    id: 105,
    uuid: '00000000-0000-4000-8000-000000000105',
    slug: 'moshow-takeda-shingen-progenitor-effect',
    name: 'Moshow MCT-J02 Takeda Shingen',
    sku: 'MU-MCT-J02',
    modelCode: 'MCT-J02',
    brandName: 'Moshow',
    categorySlug: 'mo-hinh-moshow',
    categoryName: 'Mô hình Moshow',
    scale: '1/72',
    condition: 'preowned',
    conditionPercent: 92,
    assemblyState: 'assembled',
    priceVnd: 3_150_000,
    memberPriceVnd: 2_835_000,
    stock: 2,
    soldCount: 11,
    rating: 4.9,
    reviewCount: 6,
    isFreeShipping: true,
    imageUrl: '/images/store/og-cover.jpg',
    images: ['/images/store/og-cover.jpg'],
    descriptionVi:
      'Moshow Progenitor Effect Takeda Shingen 2hand 92%, khung kim loại chắc tay, sơn hoàn thiện sắc nét, đã kiểm tra khớp tại shop.',
    descriptionEn:
      'Pre-owned 92% Moshow Progenitor Effect Takeda Shingen with die-cast frame, inspected joints and crisp factory paint.',
    updatedAt: '2026-12-19T08:00:00Z',
    createdAt: '2026-10-20T08:00:00Z',
    modelFamilyId: 14,
    partnerId: null,
  },
] as const;

export const isIndexableCategory = (category: IFakeCategory): boolean => category.isPublic && category.productCount > 0;

export const getPublicCategories = (): readonly IFakeCategory[] => FAKE_CATEGORIES;

export const findPublicCategory = (slug: string): IFakeCategory | undefined =>
  FAKE_CATEGORIES.find((category) => category.slug === slug);

export const getPublicProducts = (categorySlug?: string): readonly IFakeProduct[] =>
  categorySlug ? FAKE_PRODUCTS.filter((product) => product.categorySlug === categorySlug) : FAKE_PRODUCTS;

export const findPublicProduct = (slug: string): IFakeProduct | undefined =>
  FAKE_PRODUCTS.find((product) => product.slug === slug);
