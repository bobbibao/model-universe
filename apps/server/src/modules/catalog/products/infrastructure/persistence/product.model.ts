import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { ItemType } from '../../domain/item-type.policy.js';
import type { ISaleItem } from '../../domain/sale-item.js';

@Table({ schema: 'products', tableName: 'product', underscored: true })
export class ProductModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare sku: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare slug: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column(DataType.INTEGER) declare categoryId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare brandName: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare imageUrl: string;
  @Column(DataType.TEXT) declare scale: string | null;
  @Column(DataType.TEXT) declare modelCode: string | null;
  @Column(DataType.TEXT) declare descriptionEn: string | null;
  @Column(DataType.TEXT) declare descriptionVi: string | null;
  @Column(DataType.INTEGER) declare partnerId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare listingStatus: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare listingVersion: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare dispatchDays: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare inventoryStatus: string;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isArchived: boolean;
  @Column(DataType.INTEGER) declare catalogCanonicalId: number | null;
  @Column(DataType.TEXT) declare combinationKey: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare catalogReviewRequired: boolean;
  @Column(DataType.INTEGER) declare supplierId: number | null;
  @Column(DataType.DATE) declare ownershipVerifiedAt: Date | null;
  @Column(DataType.TEXT) declare ownershipReference: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare condition: string;
  @Column(DataType.TEXT) declare conditionNote: string | null;
  @Column(DataType.INTEGER) declare modelFamilyId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare itemTypeKey: ItemType;
  @Column({ type: DataType.JSONB, allowNull: false }) declare conditionNodeIds: number[];
  @Column({ type: DataType.TEXT, allowNull: false }) declare assemblyState: string;
  @Column(DataType.TEXT) declare boxCondition: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare includedAccessories: string[];
  @Column({ type: DataType.JSONB, allowNull: false }) declare missingAccessories: string[];
  @Column({ type: DataType.JSONB, allowNull: false }) declare defects: string[];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare priceVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare importPriceVnd: number;
  @Column(DataType.INTEGER) declare pricingReferenceMemberVnd: number | null;
  @Column(DataType.DATE) declare targetPriceApprovedAt: Date | null;
  @Column(DataType.INTEGER) declare targetPriceApprovedByUserId: number | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare listPriceVerified: boolean;
  @Column(DataType.INTEGER) declare buybackPriceVnd: number | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare stock: number;
  @Column(DataType.JSONB) declare packaging: ISaleItem['packaging'];
}
