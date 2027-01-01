import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Pictures whose uploader agreed to publish them. */
@Table({ schema: 'marketplace', tableName: 'partner_media', underscored: true })
export class PartnerMediaModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare ownerUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare url: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare sha256: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare originalName: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare publicationConsentAt: Date;
}
