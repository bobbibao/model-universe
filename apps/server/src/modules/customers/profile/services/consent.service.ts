import { Injectable } from '@nestjs/common';
import type { ConsentDto } from '../dto/consent.dto.js';
import { ConsentModel } from '../models/consent.model.js';

@Injectable()
export class ConsentService {
  async record({ analytics, marketing }: ConsentDto): Promise<void> {
    await ConsentModel.create({ analytics, marketing });
  }
}
