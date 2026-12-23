import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { FileType } from '../../domain/file-type.js';
import type { FilePurpose } from '../../domain/upload.policy.js';

/** The database lets a row change once, when its file is attached to a record. */
@Table({ schema: 'media', tableName: 'media_object', underscored: true, updatedAt: false })
export class MediaObjectModel extends Model {
  @Column({ type: DataType.UUID, allowNull: false }) declare uploadId: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare key: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare purpose: FilePurpose;
  @Column(DataType.INTEGER) declare recordId: number | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare originalName: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare mimeType: FileType;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sizeBytes: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare sha256: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare uploadedByUserId: number;
}
