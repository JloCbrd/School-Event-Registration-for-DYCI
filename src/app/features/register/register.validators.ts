import { AbstractControl, FormArray, ValidationErrors, ValidatorFn } from '@angular/forms';

import { ParticipantFormGroup } from './participant-form';

/**
 * FormArray validator for the participants list. It flags:
 * - duplicateEmails: the same email typed on two rows
 * - takenEmails: an email already registered for the selected event
 */
export function participantEmailsValidator(getTakenEmails: () => ReadonlySet<string>): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const rows = (control as FormArray<ParticipantFormGroup>).controls;
    const taken = getTakenEmails();
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    const alreadyRegistered = new Set<string>();

    for (const row of rows) {
      const email = row.controls.email.value.trim().toLowerCase();
      if (!email) {
        continue;
      }
      if (seen.has(email)) {
        duplicates.add(email);
      }
      seen.add(email);
      if (taken.has(email)) {
        alreadyRegistered.add(email);
      }
    }

    const errors: ValidationErrors = {};
    if (duplicates.size > 0) {
      errors['duplicateEmails'] = [...duplicates];
    }
    if (alreadyRegistered.size > 0) {
      errors['takenEmails'] = [...alreadyRegistered];
    }
    return Object.keys(errors).length > 0 ? errors : null;
  };
}

/** FormArray validator: the number of rows cannot exceed the slots left for the event. */
export function withinCapacityValidator(getSlotsLeft: () => number | null): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const slotsLeft = getSlotsLeft();
    const requested = (control as FormArray).length;
    return slotsLeft !== null && requested > slotsLeft
      ? { overCapacity: { slotsLeft, requested } }
      : null;
  };
}
