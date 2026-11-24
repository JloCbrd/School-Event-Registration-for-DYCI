import { FormArray } from '@angular/forms';

import { ParticipantFormGroup, createParticipantGroup } from './participant-form';
import { participantEmailsValidator, withinCapacityValidator } from './register.validators';

/** Builds FormArray rows with only the email filled in. */
function rows(...emails: string[]): ParticipantFormGroup[] {
  return emails.map((email) => createParticipantGroup({ email }));
}

describe('participantEmailsValidator', () => {
  const noneTaken = () => new Set<string>();

  it('passes when every email is different and not yet registered', () => {
    const array = new FormArray(rows('ana@example.com', 'ben@example.com'), participantEmailsValidator(noneTaken));
    expect(array.errors).toBeNull();
  });

  it('flags the same email typed on two rows, ignoring letter case and spaces', () => {
    const array = new FormArray(
      rows('ana@example.com', ' ANA@example.com '),
      participantEmailsValidator(noneTaken),
    );
    expect(array.errors?.['duplicateEmails']).toEqual(['ana@example.com']);
  });

  it('flags an email that is already registered for the event', () => {
    const taken = () => new Set(['ben@example.com']);
    const array = new FormArray(rows('ana@example.com', 'ben@example.com'), participantEmailsValidator(taken));
    expect(array.errors?.['takenEmails']).toEqual(['ben@example.com']);
    expect(array.errors?.['duplicateEmails']).toBeUndefined();
  });

  it('ignores rows where the email is still empty', () => {
    const array = new FormArray(rows('', ''), participantEmailsValidator(noneTaken));
    expect(array.errors).toBeNull();
  });

  it('re-checks when a row is added with push()', () => {
    const array = new FormArray(rows('ana@example.com'), participantEmailsValidator(noneTaken));
    array.push(createParticipantGroup({ email: 'ana@example.com' }));
    expect(array.errors?.['duplicateEmails']).toEqual(['ana@example.com']);

    array.removeAt(1);
    expect(array.errors).toBeNull();
  });
});

describe('withinCapacityValidator', () => {
  it('passes when the rows fit in the slots left', () => {
    const array = new FormArray(rows('a@x.com', 'b@x.com'), withinCapacityValidator(() => 2));
    expect(array.errors).toBeNull();
  });

  it('fails when there are more rows than slots left', () => {
    const array = new FormArray(rows('a@x.com', 'b@x.com', 'c@x.com'), withinCapacityValidator(() => 2));
    expect(array.errors?.['overCapacity']).toEqual({ slotsLeft: 2, requested: 3 });
  });

  it('passes while no event is selected yet', () => {
    const array = new FormArray(rows('a@x.com', 'b@x.com'), withinCapacityValidator(() => null));
    expect(array.errors).toBeNull();
  });
});

describe('createParticipantGroup', () => {
  it('starts empty and invalid for a new participant', () => {
    const row = createParticipantGroup();
    expect(row.controls.passCode.value).toBeNull();
    expect(row.valid).toBe(false);
  });

  it('keeps the pass code of a saved participant (edit mode)', () => {
    const row = createParticipantGroup({
      passCode: 'CP-0042',
      fullName: 'Juan Dela Cruz',
      email: 'juan@example.com',
      yearLevel: '2nd Year',
      course: 'BSIT',
    });
    expect(row.controls.passCode.value).toBe('CP-0042');
    expect(row.valid).toBe(true);
  });

  it('rejects names with numbers and emails without a domain', () => {
    const row = createParticipantGroup({ fullName: 'Juan 123', email: 'juan@school', yearLevel: '1st Year' });
    expect(row.controls.fullName.hasError('pattern')).toBe(true);
    expect(row.controls.email.hasError('pattern')).toBe(true);
  });
});
