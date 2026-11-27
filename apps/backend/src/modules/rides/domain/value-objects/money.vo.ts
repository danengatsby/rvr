import { DomainValidationError } from '@/modules/rides/domain/errors/domain.error';
import { err, ok, type Result } from '@/modules/rides/domain/result';

export class Money {
  private constructor(
    public readonly amount: number,
    public readonly currency: 'RON'
  ) {}

  static create(amount: number, currency: 'RON' = 'RON'): Result<Money, DomainValidationError> {
    if (!Number.isFinite(amount) || amount < 0) {
      return err(new DomainValidationError(`Money amount must be a positive value, received ${amount}`));
    }

    return ok(new Money(Number(amount.toFixed(2)), currency));
  }

  add(other: Money) {
    return Money.create(this.amount + other.amount, this.currency);
  }

  multiply(multiplier: number) {
    return Money.create(this.amount * multiplier, this.currency);
  }
}
