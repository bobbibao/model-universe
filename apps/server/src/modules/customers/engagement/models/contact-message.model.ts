import { Column, DataType, Model, Table } from 'sequelize-typescript';

@Table({ schema: 'engagement', tableName: 'contact_message', underscored: true })
export class ContactMessageModel extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) declare name: string;
  @Column({ type: DataType.STRING, allowNull: false }) declare email: string;
  @Column(DataType.STRING) declare phone: string | null;
  @Column(DataType.STRING) declare company: string | null;
  @Column({ type: DataType.TEXT, allowNull: false }) declare message: string;
  @Column({ type: DataType.STRING(32), allowNull: false, defaultValue: 'NEW' }) declare status: 'NEW' | 'HANDLED';
}
