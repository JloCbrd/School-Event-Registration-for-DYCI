import { Registration } from '../models/registration.model';
import { formatPassCode, nextPassNumber, normalizePassCode } from './pass-code';

describe('pass codes', () => {
  it('formats a number as CP-0000', () => {
    expect(formatPassCode(42)).toBe('CP-0042');
  });

  it('accepts the different ways people type or scan a code', () => {
    for (const input of ['cp-42', 'CP0042', '42', ' CP-0042 ']) {
      expect(normalizePassCode(input)).toBe('CP-0042');
    }
  });

  it('gives the next number after the highest pass code', () => {
    const registrations = [
      { participants: [{ passCode: 'CP-0007' }, { passCode: 'CP-0003' }] },
      { participants: [{ passCode: 'CP-0012' }] },
    ] as unknown as Registration[];
    expect(nextPassNumber(registrations)).toBe(13);
    expect(nextPassNumber([])).toBe(1);
  });
});
