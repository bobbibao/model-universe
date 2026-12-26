import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { FACT_KINDS, type ICustomerFact } from '../../../domain/assistant/customer-fact.js';

@Table({ schema: 'agent_gateway', tableName: 'customer_fact', underscored: true, timestamps: false })
export class CustomerFactModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare userId: number;
  @Column({ type: DataType.TEXT, allowNull: false, validate: { isIn: [[...FACT_KINDS]] } })
  declare kind: ICustomerFact['kind'];
  @Column({ type: DataType.STRING(160), allowNull: false }) declare text: string;
  @Column({ type: DataType.STRING(300), allowNull: false }) declare quote: string;
  @Column({ type: DataType.DATE, allowNull: false }) declare learnedAt: Date;
}
