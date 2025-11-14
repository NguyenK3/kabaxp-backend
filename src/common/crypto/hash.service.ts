import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import * as argon2 from 'argon2';

@Injectable()
export class HashService {
  sha256(input: string | Buffer) {
    return crypto.createHash('sha256').update(input).digest('hex');
  }
  randomId(bytes = 32) {
    return crypto.randomBytes(bytes).toString('base64url');
  }
  async hashPassword(plain: string) {
    return argon2.hash(plain, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 3,
      parallelism: 1,
    });
  }
  verifyPassword(hash: string, plain: string) {
    return argon2.verify(hash, plain);
  }
}
