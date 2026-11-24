import { Registration } from '../models/registration.model';

const PREFIX = 'CP-';

/** 42 -> "CP-0042" */
export function formatPassCode(number: number): string {
  return PREFIX + String(number).padStart(4, '0');
}

/** The number to use for the next new pass (highest existing number + 1). */
export function nextPassNumber(registrations: readonly Registration[]): number {
  let highest = 0;
  for (const registration of registrations) {
    for (const participant of registration.participants) {
      const value = parseInt(participant.passCode.slice(PREFIX.length), 10);
      if (!Number.isNaN(value) && value > highest) {
        highest = value;
      }
    }
  }
  return highest + 1;
}

/** Accepts "cp-42", "CP0042", "42" or " CP-0042 " and returns "CP-0042". */
export function normalizePassCode(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, '');
  const digits = cleaned.replace(/^CP-?/, '');
  return /^\d{1,6}$/.test(digits) ? formatPassCode(Number(digits)) : cleaned;
}
