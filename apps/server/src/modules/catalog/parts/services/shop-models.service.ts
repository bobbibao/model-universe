import { Injectable } from '@nestjs/common';
import { foldSearch } from '#database/folded-search.js';
import { PartProductsFacade } from '../../products/index.js';
import { MAX_NAME, optionalPictureSchema } from '../dto/fields.js';
import {
  type ListShopModelsDto,
  MAX_CODE,
  MAX_SCALE,
  type PartModelDto,
  type ShopModelsDto,
} from '../dto/part-model.dto.js';
import { oneOfEach, spokenOf } from '../policies/shop-models.policy.js';
import { PartModelsService } from './part-models.service.js';

const MAX_SUGGESTED = 10;

type ShopModel = Omit<ShopModelsDto[number], 'modelId'>;

const filled = (text: string | null): string | null => {
  const trimmed = text?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

/** By its code, or by the same name, brand and scale: the two things nobody may enter twice. */
const isSame = (model: ShopModel, known: PartModelDto): boolean =>
  model.code.toLowerCase() === known.code.toLowerCase() ||
  (model.name.toLowerCase() === known.name.toLowerCase() &&
    model.brandName === known.brandName &&
    model.scale === known.scale &&
    known.modelVersion === null);

/** Suggests the models of the shop's own products, so that nobody types what the shop knows already. */
@Injectable()
export class ShopModelsService {
  constructor(
    private readonly products: PartProductsFacade,
    private readonly models: PartModelsService,
  ) {}

  /** What matches every word of `q`, or else what `partName` speaks of. One that somebody hid stays hidden. */
  async suggest({ q = '', partName = '' }: ListShopModelsDto): Promise<ShopModelsDto> {
    const wanted = foldSearch(q);
    const fromName = foldSearch(partName);
    if (!wanted && !fromName) return [];
    const [products, known] = await Promise.all([this.products.listOwnModels(), this.models.listAll()]);
    const models = oneOfEach(products).map(({ sku, modelCode, name, otherNames, brandName, scale, imageUrl }) => ({
      shown: {
        code: (filled(modelCode) ?? sku).slice(0, MAX_CODE),
        name: name.trim(),
        brandName: brandName.trim().slice(0, MAX_NAME),
        scale: filled(scale)?.slice(0, MAX_SCALE) ?? null,
        imageUrl: optionalPictureSchema.safeParse(imageUrl).data ?? null,
      },
      names: [name, modelCode ?? '', sku, ...otherNames].map(foldSearch),
      brand: foldSearch(brandName),
    }));
    const words = wanted.split(' ');
    const found = wanted
      ? models.filter(({ names, brand }) => {
          const text = [...names, brand].join(' ');
          return words.every((word) => text.includes(word));
        })
      : spokenOf(models, fromName);
    return found
      .map(({ shown }) => ({ shown, same: known.find((model) => isSame(shown, model)) }))
      .filter(({ same }) => same?.isActive !== false)
      .slice(0, MAX_SUGGESTED)
      .map(({ shown, same }) => ({ modelId: same?.id ?? null, ...shown }));
  }
}
