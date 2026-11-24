import { ChangeDetectionStrategy, Component, OnInit, input, output } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';

import { CampusEvent, EVENT_CATEGORIES, EventCategory, EventDraft } from '@core/models/event.model';
import { todayIso } from '@core/utils/stats';
import { ModalComponent } from '@shared/components/modal/modal.component';

type EventField = 'title' | 'category' | 'date' | 'time' | 'venue' | 'capacity' | 'description';

/** Blocks dates before today (only used when creating a new event). */
function notInPast(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  return value && value < todayIso() ? { pastDate: true } : null;
}

/** Create/edit dialog for an event. It only collects data; the parent saves it. */
@Component({
  selector: 'app-event-form',
  imports: [ReactiveFormsModule, ModalComponent],
  templateUrl: './event-form.component.html',
  styleUrl: './event-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventFormComponent implements OnInit {
  /** The event being edited, or null when creating a new one. */
  readonly event = input<CampusEvent | null>(null);
  /** Capacity cannot go below the participants who already hold a slot. */
  readonly minCapacity = input(1);
  readonly saving = input(false);

  readonly save = output<EventDraft>();
  readonly cancel = output<void>();

  protected readonly categories = EVENT_CATEGORIES;

  protected readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(80)],
    }),
    category: new FormControl<EventCategory>('Academic', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    date: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    time: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    venue: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(60)],
    }),
    capacity: new FormControl<number | null>(50, {
      validators: [Validators.required, Validators.max(1000), Validators.pattern(/^\d+$/)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
  });

  ngOnInit(): void {
    const editing = this.event();
    const controls = this.form.controls;

    controls.capacity.addValidators(Validators.min(this.minCapacity()));

    if (editing) {
      this.form.setValue({
        title: editing.title,
        category: editing.category,
        date: editing.date,
        time: editing.time,
        venue: editing.venue,
        capacity: editing.capacity,
        description: editing.description,
      });
    }

    // Past dates are only blocked for events that have not started yet.
    if (!editing || editing.date >= todayIso()) {
      controls.date.addValidators(notInPast);
    }
    controls.capacity.updateValueAndValidity();
    controls.date.updateValueAndValidity();
  }

  protected get isEditing(): boolean {
    return this.event() !== null;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.save.emit({
      title: value.title.trim(),
      category: value.category,
      date: value.date,
      time: value.time,
      venue: value.venue.trim(),
      capacity: Number(value.capacity),
      description: value.description.trim(),
    });
  }

  /** Message for a control, shown only after the user touched it. */
  protected error(name: EventField): string | null {
    const control = this.form.controls[name];
    if (!control.invalid || !(control.touched || control.dirty)) {
      return null;
    }
    if (control.hasError('required')) {
      return name === 'capacity' ? 'Enter how many people can attend.' : 'This field is required.';
    }
    if (control.hasError('minlength')) {
      return 'Use at least 3 characters.';
    }
    if (control.hasError('maxlength')) {
      const max = control.getError('maxlength').requiredLength;
      return `Keep this under ${max} characters.`;
    }
    if (control.hasError('pastDate')) {
      return 'Choose today or a future date.';
    }
    if (control.hasError('pattern')) {
      return 'Use a whole number.';
    }
    if (control.hasError('max')) {
      return 'The maximum capacity is 1000.';
    }
    if (control.hasError('min')) {
      const min = this.minCapacity();
      return min > 1
        ? `${min} participants are already registered, so capacity cannot be lower than that.`
        : 'Capacity must be at least 1.';
    }
    return null;
  }
}
