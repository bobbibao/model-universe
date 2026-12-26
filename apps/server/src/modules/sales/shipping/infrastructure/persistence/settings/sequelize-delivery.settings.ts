import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type {
  IDeliverySettings,
  IStoredCarton,
} from '../../../application/settings/ports/delivery-settings.interface.js';
import {
  DEFAULT_LEAD_HOURS,
  type IShippingOrigin,
  type IShowroom,
  showroomAt,
} from '../../../domain/settings/delivery-setup.js';
import { DEFAULT_PACKING_CONFIG, type IPackingConfig } from '../../../domain/packing/packing-config.js';
import { ShippingCartonModel } from '../packing/shipping-carton.model.js';

/** The shop's existing keys. */
const KEYS = { origin: 'shipping.origin', showroom: 'shipping.showroom', packing: 'shipping.packing' } as const;

@Injectable()
export class SequelizeDeliverySettings implements IDeliverySettings {
  constructor(
    private readonly sequelize: Sequelize,
    @InjectModel(ShippingCartonModel) private readonly cartons: typeof ShippingCartonModel,
  ) {}

  async findOrigin(): Promise<IShippingOrigin | null> {
    const origin = await this.read<IShippingOrigin>(KEYS.origin);
    // An origin of the carrier before SuperAI has no warehouse and is chosen again.
    return origin?.warehouseCode ? (origin as IShippingOrigin) : null;
  }

  saveOrigin(origin: IShippingOrigin): Promise<void> {
    return this.write(KEYS.origin, origin);
  }

  async findShowroom(): Promise<IShowroom | null> {
    const showroom = await this.read<IShowroom>(KEYS.showroom);
    if (showroom) return { leadHours: DEFAULT_LEAD_HOURS, ...showroom } as IShowroom;
    const origin = await this.findOrigin();
    return origin && showroomAt(origin);
  }

  saveShowroom(showroom: IShowroom): Promise<void> {
    return this.write(KEYS.showroom, showroom);
  }

  async getPacking(): Promise<IPackingConfig> {
    const saved = await this.read<IPackingConfig>(KEYS.packing);
    return {
      settings: { ...DEFAULT_PACKING_CONFIG.settings, ...saved?.settings },
      carriers: { ...DEFAULT_PACKING_CONFIG.carriers, ...saved?.carriers },
      fallback: saved?.fallback ?? DEFAULT_PACKING_CONFIG.fallback,
    };
  }

  savePacking(config: IPackingConfig): Promise<void> {
    return this.write(KEYS.packing, config);
  }

  async listCartons(): Promise<IStoredCarton[]> {
    const rows = await this.cartons.findAll({
      order: [
        ['innerLengthCm', 'ASC'],
        ['code', 'ASC'],
      ],
    });
    return rows.map((row) => ({
      code: row.code,
      name: row.name,
      innerLengthCm: row.innerLengthCm,
      innerWidthCm: row.innerWidthCm,
      innerHeightCm: row.innerHeightCm,
      outerLengthCm: row.outerLengthCm,
      outerWidthCm: row.outerWidthCm,
      outerHeightCm: row.outerHeightCm,
      tareWeightGram: row.tareWeightGram,
      costVnd: row.costVnd,
      maxLoadGram: row.maxLoadGram,
      isActive: row.isActive,
    }));
  }

  async saveCarton(carton: IStoredCarton): Promise<void> {
    await this.cartons.upsert({ ...carton }, { conflictFields: ['code'] });
  }

  private async read<T>(key: string): Promise<Partial<T> | null> {
    const [row] = await this.sequelize.query<{ value: Partial<T> | null }>(
      'SELECT config_value::jsonb AS value FROM settings.config WHERE config_key = :key',
      { replacements: { key }, type: QueryTypes.SELECT },
    );
    return row?.value ?? null;
  }

  private async write(key: string, value: object): Promise<void> {
    await this.sequelize.query(
      `INSERT INTO settings.config (config_key, config_value, created_at, updated_at)
       VALUES (:key, :value, now(), now())
       ON CONFLICT (config_key) DO UPDATE SET config_value = excluded.config_value, updated_at = now()`,
      { replacements: { key, value: JSON.stringify(value) } },
    );
  }
}
