import type { IDeliveryAddress, IRecipient } from '@mu/domain';
import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'identity', tableName: 'customer_address', underscored: true })
export class AddressModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.STRING(80), allowNull: false }) declare label: string;
  /** The same request sent twice saves one address. */
  @Column({ type: DataType.STRING(128), allowNull: false }) declare requestKey: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare shipping: IRecipient & { readonly note: string | null };
  /** `null` for an address typed as text, without the areas of the courier. */
  @Column(DataType.JSONB) declare delivery: IDeliveryAddress | null;
  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 1 }) declare version: number;
}
