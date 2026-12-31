import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ItemType } from '../../../domain/products/item-type.policy.js';
import type { InventoryStatus, IProductSheet, ModelKind } from '../../../domain/products/product-sheet.js';
import type { IPackaging } from '../../../domain/sale-items/sale-item.js';

@Table({ schema: 'products', tableName: 'product', underscored: true })
export class ProductModel extends Model {
  /** A loose part has more about it in `catalog/parts`; the lists and prices of models leave it out. */
  @Column({ type: DataType.TEXT, allowNull: false, defaultValue: 'model' }) declare kind: 'model' | 'part';
  @Column({ type: DataType.UUID, allowNull: false }) declare uuid: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare sku: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare slug: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column(DataType.INTEGER) declare categoryId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare brandName: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare imageUrl: string;
  @Column(DataType.TEXT) declare scale: string | null;
  @Column(DataType.TEXT) declare modelCode: string | null;
  @Column(DataType.TEXT) declare modelKind: ModelKind | null;
  @Column(DataType.TEXT) declare description: string | null;
  @Column(DataType.TEXT) declare descriptionEn: string | null;
  @Column(DataType.TEXT) declare descriptionVi: string | null;
  @Column(DataType.INTEGER) declare partnerId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare listingStatus: string;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare listingVersion: number;
  @Column(DataType.TEXT) declare listingRequestKey: string | null;
  @Column(DataType.TEXT) declare listingRequestDigest: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare dispatchDays: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare inventoryStatus: InventoryStatus;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isArchived: boolean;
  /** The main product of an older one without a model family. */
  @Column(DataType.INTEGER) declare parentProductId: number | null;
  @Column(DataType.INTEGER) declare catalogCanonicalId: number | null;
  @Column(DataType.TEXT) declare combinationKey: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare catalogReviewRequired: boolean;
  @Column(DataType.INTEGER) declare supplierId: number | null;
  @Column(DataType.DATE) declare ownershipVerifiedAt: Date | null;
  @Column(DataType.TEXT) declare ownershipReference: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare condition: string;
  @Column(DataType.INTEGER) declare conditionPercent: number | null;
  @Column(DataType.TEXT) declare conditionNote: string | null;
  @Column(DataType.INTEGER) declare modelFamilyId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare itemTypeKey: ItemType;
  @Column({ type: DataType.JSONB, allowNull: false }) declare conditionNodeIds: number[];
  @Column({ type: DataType.TEXT, allowNull: false }) declare assemblyState: IProductSheet['assemblyState'];
  @Column(DataType.TEXT) declare boxCondition: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare includedAccessories: string[];
  @Column({ type: DataType.JSONB, allowNull: false }) declare missingAccessories: string[];
  @Column({ type: DataType.JSONB, allowNull: false }) declare defects: string[];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare priceVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare importPriceVnd: number;
  @Column(DataType.INTEGER) declare pricingReferenceMemberVnd: number | null;
  /** S of a used unit of it. */
  @Column(DataType.INTEGER) declare pricingReferencePreownedVnd: number | null;
  @Column(DataType.DATE) declare targetPriceApprovedAt: Date | null;
  @Column(DataType.INTEGER) declare targetPriceApprovedByUserId: number | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare listPriceVerified: boolean;
  @Column(DataType.INTEGER) declare buybackPriceVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare stock: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare sold: number;
  @Column({ type: DataType.DOUBLE, allowNull: false, defaultValue: 0 }) declare rating: number;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 }) declare reviewCount: number;
  @Column(DataType.JSONB) declare packaging: IPackaging | null;
  @Column(DataType.TEXT) declare weight: string | null;
  @Column(DataType.TEXT) declare dimensions: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isFeatured: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare serviceReferenceEnabled: boolean;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare publicationRequiresIntake: boolean;
  @Column({ type: DataType.TEXT, allowNull: false }) declare salesChannel: string;
  /** When the shop received it. */
  @Column(DataType.DATE) declare productionDate: Date | null;
}
