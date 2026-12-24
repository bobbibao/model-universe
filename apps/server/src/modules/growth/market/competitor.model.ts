import { Column, DataType, Model, Table } from 'sequelize-typescript';

/** Another shop we compare ourselves with. What was observed of it goes when it goes. */
@Table({ schema: 'market', tableName: 'market_competitor', underscored: true })
export class CompetitorModel extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) declare name: string;
  /** Its own shop on the web; only pages there may be watched. */
  @Column(DataType.TEXT) declare website: string | null;
  @Column(DataType.TEXT) declare notes: string | null;
  @Column({ type: DataType.BOOLEAN, allowNull: false }) declare isActive: boolean;
}
