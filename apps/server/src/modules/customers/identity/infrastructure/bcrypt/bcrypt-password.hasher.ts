import { Injectable } from '@nestjs/common';
import { compare } from 'bcryptjs';
import type { IPasswordHasher } from '../../application/ports/password-hasher.interface.js';

/** Of a random password nobody knows, with the cost of the real ones. */
const HASH_OF_NOBODY = '$2b$10$YBMYNOKdLLa.s27WUxZNXuEJ6/bOJxir3kF4bfzI4fdvUfsQ0Q7nW';

/** The library and cost of the shop so far, so every existing password keeps working. */
@Injectable()
export class BcryptPasswordHasher implements IPasswordHasher {
  verify(password: string, hash: string = HASH_OF_NOBODY): Promise<boolean> {
    return compare(password, hash);
  }
}
