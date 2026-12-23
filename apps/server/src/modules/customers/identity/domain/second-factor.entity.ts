import { createHash, randomInt } from 'node:crypto';

const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_LENGTH = 16;
/** Without the characters people mix up. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

/** Long enough that nobody guesses one from its hash. Shown once, in groups of four. */
export const createRecoveryCodes = (): string[] =>
  Array.from({ length: RECOVERY_CODE_COUNT }, () =>
    Array.from({ length: RECOVERY_CODE_LENGTH }, (_, index) => {
      const character = RECOVERY_ALPHABET.charAt(randomInt(RECOVERY_ALPHABET.length));
      return index > 0 && index % 4 === 0 ? `-${character}` : character;
    }).join(''),
  );

const hashRecoveryCode = (code: string): string =>
  createHash('sha256').update(code.replaceAll(/[\s-]/g, '').toUpperCase()).digest('hex');

export interface ISecondFactorProps {
  readonly userId: number;
  /** Of the authenticator app; `null` until the person proved that the app works. */
  readonly secret: string | null;
  /** Of an app the person is adding; the current one keeps working until then. */
  readonly pendingSecret: string | null;
  /** The half minute of the last code: a code works once, and so does every earlier one. */
  readonly lastTimeStep: number;
  readonly recoveryCodeHashes: readonly string[];
}

/** What an admin or staff member needs besides the password. */
export class SecondFactor {
  private constructor(private current: ISecondFactorProps) {}

  static create(userId: number): SecondFactor {
    return new SecondFactor({ userId, secret: null, pendingSecret: null, lastTimeStep: 0, recoveryCodeHashes: [] });
  }

  /** For repositories only. */
  static restore(props: ISecondFactorProps): SecondFactor {
    return new SecondFactor(props);
  }

  get props(): ISecondFactorProps {
    return this.current;
  }

  get isEnabled(): boolean {
    return this.current.secret !== null;
  }

  beginSetup(pendingSecret: string): void {
    this.current = { ...this.current, pendingSecret };
  }

  /** The app showed the right code: it replaces the earlier app and every earlier recovery code. */
  confirmSetup(timeStep: number, recoveryCodes: readonly string[]): void {
    this.current = {
      ...this.current,
      secret: this.current.pendingSecret,
      pendingSecret: null,
      lastTimeStep: timeStep,
      recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
    };
  }

  useCode(timeStep: number): void {
    this.current = { ...this.current, lastTimeStep: timeStep };
  }

  /** `false` when it is none of the codes that are left. */
  useRecoveryCode(code: string): boolean {
    const used = hashRecoveryCode(code);
    const { recoveryCodeHashes } = this.current;
    if (!recoveryCodeHashes.includes(used)) return false;
    this.current = { ...this.current, recoveryCodeHashes: recoveryCodeHashes.filter((hash) => hash !== used) };
    return true;
  }
}
