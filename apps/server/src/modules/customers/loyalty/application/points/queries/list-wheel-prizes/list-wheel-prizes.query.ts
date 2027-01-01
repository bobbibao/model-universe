import { Query } from '@nestjs/cqrs';
import type { IWheelPrize } from '../../../../domain/points/wheel.policy.js';

export class ListWheelPrizesQuery extends Query<IWheelPrize[]> {}
