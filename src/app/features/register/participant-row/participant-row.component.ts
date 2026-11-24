import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { AbstractControl, ReactiveFormsModule } from '@angular/forms';

import { YEAR_LEVELS } from '@core/models/registration.model';
import { IconComponent } from '@shared/components/icon/icon.component';
import { ParticipantFormGroup } from '../participant-form';

/** One participant's fields. The parent owns the FormArray and passes in this row's FormGroup. */
@Component({
  selector: 'app-participant-row',
  imports: [ReactiveFormsModule, IconComponent],
  templateUrl: './participant-row.component.html',
  styleUrl: './participant-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParticipantRowComponent {
  readonly group = input.required<ParticipantFormGroup>();
  readonly index = input.required<number>();
  readonly canRemove = input(true);
  /** True when this saved participant already checked in (edit mode). */
  readonly checkedIn = input(false);
  /** Set by the parent when the array-level validator flags this row's email. */
  readonly emailIssue = input<'duplicate' | 'taken' | null>(null);

  readonly remove = output<void>();

  protected readonly yearLevels = YEAR_LEVELS;

  private shown(control: AbstractControl): boolean {
    return control.invalid && (control.touched || control.dirty);
  }

  protected nameError(): string | null {
    const control = this.group().controls.fullName;
    if (!this.shown(control)) {
      return null;
    }
    if (control.hasError('required')) {
      return 'Enter the participant\u2019s full name.';
    }
    if (control.hasError('minlength')) {
      return 'Use at least 2 characters.';
    }
    if (control.hasError('maxlength')) {
      return 'Keep the name under 60 characters.';
    }
    return 'Use letters only. Spaces, dots, hyphens and apostrophes are fine.';
  }

  protected emailError(): string | null {
    const control = this.group().controls.email;
    if (this.shown(control)) {
      return control.hasError('required')
        ? 'Enter an email address.'
        : 'Enter a valid email, like juan@example.com.';
    }
    if (this.emailIssue() === 'taken') {
      return 'This email is already registered for the selected event.';
    }
    if (this.emailIssue() === 'duplicate') {
      return 'This email appears more than once in this registration.';
    }
    return null;
  }

  protected yearError(): string | null {
    const control = this.group().controls.yearLevel;
    return this.shown(control) ? 'Choose a year level.' : null;
  }

  protected courseError(): string | null {
    const control = this.group().controls.course;
    return this.shown(control) ? 'Keep this under 40 characters.' : null;
  }
}
