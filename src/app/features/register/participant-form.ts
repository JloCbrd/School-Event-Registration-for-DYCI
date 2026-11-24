import { FormControl, FormGroup, Validators } from '@angular/forms';

import { ParticipantEdit } from '@core/models/registration.model';

/** A registration can hold at most this many participants. */
export const MAX_PARTICIPANTS = 10;

/** Letters (including accents like ñ), spaces, dots, hyphens and apostrophes. */
const NAME_PATTERN = /^[\p{L}][\p{L}\s.'-]*$/u;
/** Something@something.tld (Angular's built-in email check allows "name@school" without a domain). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * One row of the FormArray: the form for a single participant.
 * Pass `initial` to fill the row, for example when editing a saved registration.
 * `passCode` is a hidden control: saved rows keep their code, new rows have null.
 */
export function createParticipantGroup(initial: Partial<ParticipantEdit> = {}) {
  return new FormGroup({
    passCode: new FormControl<string | null>(initial.passCode ?? null),
    fullName: new FormControl(initial.fullName ?? '', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(60),
        Validators.pattern(NAME_PATTERN),
      ],
    }),
    email: new FormControl(initial.email ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80), Validators.pattern(EMAIL_PATTERN)],
    }),
    yearLevel: new FormControl(initial.yearLevel ?? '', { nonNullable: true, validators: [Validators.required] }),
    course: new FormControl(initial.course ?? '', { nonNullable: true, validators: [Validators.maxLength(40)] }),
  });
}

export type ParticipantFormGroup = ReturnType<typeof createParticipantGroup>;
