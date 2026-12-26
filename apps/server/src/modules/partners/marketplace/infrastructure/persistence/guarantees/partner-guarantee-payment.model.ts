import { Column, DataType, Model, Table } from 'sequelize-typescript';
import type { GuaranteeTransferKind } from '../../../domain/guarantees/guarantee.entity.js';
import type { IPayoutAccount } from '../../../domain/partners/partner-application.js';

/** The ledger of guarantees. The database refuses to change or delete an entry. */
@Table({ schema: 'marketplace', tableName: 'partner_guarantee_payment', underscored: true })
export class PartnerGuaranteePaymentModel extends Model {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare guaranteeId: number;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare actorUserId: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare kind: GuaranteeTransferKind;
  @Column({ type: DataType.INTEGER, allowNull: false }) declare amountVnd: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare externalReference: string;
  @Column({ type: DataType.TEXT, allowNull: false }) declare reason: string;
  @Column({ type: DataType.JSONB, allowNull: false }) declare bankSnapshot: IPayoutAccount;
}
