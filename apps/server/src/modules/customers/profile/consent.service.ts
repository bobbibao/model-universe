import { Injectable } from '@nestjs/common';
import type { ConsentDto } from './consent.dto.js';
import { ConsentModel } from './consent.model.js';

@Injectable()
export class ConsentService {
  async record({ analytics, marketing }: ConsentDto): Promise<void> {
    await ConsentModel.create({ analytics, marketing });
  }
}
