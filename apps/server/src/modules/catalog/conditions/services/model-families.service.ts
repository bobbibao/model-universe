import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { containsPattern } from '#database/folded-search.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ModelFamilyDto } from '../dto/model-family.dto.js';
import { ModelFamilyModel } from '../models/model-family.model.js';
import { ProductConditionsRegistry } from './product-conditions.registry.js';

const MAX_FOUND = 50;

/** A model, whatever condition its products are in. */
export interface IModelFamily {
  readonly id: number;
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly scale: string | null;
  /** What all its products have in common, for the ones added later. */
  readonly identity: object;
}

export type INewModelFamily = Omit<IModelFamily, 'id'>;

const toFamily = ({ id, partnerId, name, brandName, modelCode, scale, identity }: ModelFamilyModel): IModelFamily => ({
  id: id as number,
  partnerId,
  name,
  brandName,
  modelCode,
  scale,
  identity,
});

/** The key of today's catalog: upper case and extra spaces do not make another model. */
const identityKey = ({
  partnerId,
  brandName,
  modelCode,
  name,
  scale,
}: Omit<IModelFamily, 'id' | 'identity'>): string => {
  const normalized = [brandName, modelCode, name, scale].map((text) =>
    (text ?? '').trim().toLocaleLowerCase().replaceAll(/\s+/g, ' '),
  );
  return createHash('sha256')
    .update(JSON.stringify([partnerId, ...normalized]))
    .digest('hex');
};

@Injectable()
export class ModelFamiliesService {
  constructor(private readonly registry: ProductConditionsRegistry) {}

  /** The shop's own models by name, the first ones only. */
  async search(text: string): Promise<ModelFamilyDto[]> {
    const contains = { [Op.iLike]: containsPattern(text) };
    const rows = await ModelFamilyModel.findAll({
      where: { partnerId: null, [Op.or]: [{ name: contains }, { modelCode: contains }] },
      order: [
        ['name', 'ASC'],
        ['id', 'ASC'],
      ],
      limit: MAX_FOUND,
    });
    const pictures = await this.registry.products.picturesOf(rows.map(({ id }) => id as number));
    return rows.map((row) => {
      const { id, name, brandName, modelCode, scale } = toFamily(row);
      return { id, name, brandName, modelCode, scale, imageUrl: pictures.get(id) ?? null };
    });
  }

  async find(id: number, transaction?: ITransaction): Promise<IModelFamily | null> {
    const row = await ModelFamilyModel.findByPk(id, {
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toFamily(row);
  }

  async findOrAdd(family: INewModelFamily, transaction: ITransaction): Promise<IModelFamily> {
    const [row] = await ModelFamilyModel.findOrCreate({
      where: { identityKey: identityKey(family) },
      defaults: { ...family },
      transaction: toSequelizeTransaction(transaction),
    });
    return toFamily(row);
  }

  /** Its key stays: the next product under the old name still belongs to it. */
  async rename(id: number, family: Omit<INewModelFamily, 'partnerId'>, transaction: ITransaction): Promise<void> {
    await ModelFamilyModel.update({ ...family }, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }
}
