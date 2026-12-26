import { Injectable } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import type { IPasswordHasher } from '../../application/passwords/ports/password-hasher.interface.js';

const COST = 10;
/** Of a random password nobody knows, with the cost of the real ones. */
const HASH_OF_NOBODY = '$2b$10$YBMYNOKdLLa.s27WUxZNXuEJ6/bOJxir3kF4bfzI4fdvUfsQ0Q7nW';

/** The library and cost of the shop so far, so every existing password keeps working. */
@Injectable()
export class BcryptPasswordHasher implements IPasswordHasher {
  hash(password: string): Promise<string> {
    return hash(password, COST);
  }

  verify(password: string, passwordHash: string = HASH_OF_NOBODY): Promise<boolean> {
    return compare(password, passwordHash);
  }
}
