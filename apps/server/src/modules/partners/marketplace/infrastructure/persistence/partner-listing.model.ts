import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { AssemblyState, ListingCondition, ListingStatus } from '../../domain/listing.entity.js';

/**
 * The columns of a product that a seller fills in. The table belongs to the products module; marketplace writes only the
 * rows that have a seller, and nobody else changes those.
 */
@Table({ schema: 'products', tableName: 'product', underscored: true })
export class PartnerListingModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare partnerId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare listingStatus: ListingStatus;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare listingVersion: number;
  @Column(DataType.TEXT) declare listingRequestKey: string | null;
  @Column(DataType.TEXT) declare listingRequestDigest: string | null;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare dispatchDays: number;
  @Column({ type: DataType.UUID, allowNull: false }) declare uuid: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare slug: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare sku: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare brandName: string;
  @Column(DataType.TEXT) declare modelCode: string | null;
  @Column(DataType.TEXT) declare scale: string | null;
  @Column(DataType.TEXT) declare description: string | null;
  @Column(DataType.TEXT) declare descriptionEn: string | null;
  @Column(DataType.TEXT) declare descriptionVi: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare condition: ListingCondition;
  @Column({ type: DataType.TEXT, allowNull: false }) declare assemblyState: AssemblyState;
  @Column(DataType.TEXT) declare boxCondition: string | null;
  @Column({ type: DataType.JSONB, allowNull: false }) declare includedAccessories: readonly string[];
  @Column({ type: DataType.JSONB, allowNull: false }) declare defects: readonly string[];
  @Column({ type: DataType.INTEGER, allowNull: false }) declare priceVnd: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare stock: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare imageUrl: string;
  @Column(DataType.INTEGER) declare categoryId: number | null;
  @Column(DataType.TEXT) declare weight: string | null;
  @Column(DataType.TEXT) declare dimensions: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isArchived: boolean;
  @Column(DataType.DATE) declare productionDate: Date | null;
}
