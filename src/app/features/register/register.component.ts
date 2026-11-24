import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent } from '@core/models/event.model';
import {
  ParticipantEdit,
  Registration,
  RegistrationDraft,
  RegistrationEdit,
  RegistrationType,
} from '@core/models/registration.model';
import { AuthService } from '@core/services/auth.service';
import { EventService } from '@core/services/event.service';
import { RegistrationService } from '@core/services/registration.service';
import { ToastService } from '@core/services/toast.service';
import { describeHttpError } from '@core/utils/http-error';
import { isPast, slotsTaken, sortByStart } from '@core/utils/stats';
import { CapacityBarComponent } from '@shared/components/capacity-bar/capacity-bar.component';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingSkeletonComponent } from '@shared/components/loading-skeleton/loading-skeleton.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '@shared/components/status-badge/status-badge.component';
import { TicketPassComponent } from '@shared/components/ticket-pass/ticket-pass.component';
import {
  MAX_PARTICIPANTS,
  ParticipantFormGroup,
  createParticipantGroup,
} from './participant-form';
import { ParticipantRowComponent } from './participant-row/participant-row.component';
import { participantEmailsValidator, withinCapacityValidator } from './register.validators';

const GROUP_NAME_VALIDATORS = [
  Validators.required,
  Validators.minLength(2),
  Validators.maxLength(60),
];

/**
 * Group registration. One form creates one registration with many participants,
 * using a FormArray: each "Add participant" click adds another FormGroup row.
 *
 * The same page edits a saved registration (route /registrations/:id/edit):
 * the saved participants are loaded back into the FormArray, one row each.
 */
@Component({
  selector: 'app-register',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    CapacityBarComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    LoadingSkeletonComponent,
    PageHeaderComponent,
    ParticipantRowComponent,
    StatusBadgeComponent,
    TicketPassComponent,
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);

  protected readonly maxParticipants = MAX_PARTICIPANTS;

  /** Set when the page opens as /registrations/:id/edit. */
  private readonly editId: number | null = this.readEditId();
  protected readonly isEditMode = this.editId !== null;

  // ---------- data ----------
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  private readonly events = signal<CampusEvent[]>([]);
  private readonly registrations = signal<Registration[]>([]);
  private readonly selectedEventId = signal<number | null>(null);
  /** The saved registration being edited (null when creating a new one). */
  protected readonly editing = signal<Registration | null>(null);

  /** Events that have not started yet, soonest first. */
  protected readonly openEvents = computed(() =>
    sortByStart(this.events().filter((event) => !isPast(event))),
  );

  protected readonly selectedEvent = computed(
    () => this.events().find((event) => event.id === this.selectedEventId()) ?? null,
  );

  /** Every registration except the one being edited (its own slots and emails do not count against it). */
  private readonly otherRegistrations = computed(() => {
    const editingId = this.editing()?.id;
    return this.registrations().filter((registration) => registration.id !== editingId);
  });

  protected readonly takenSlots = computed(() => {
    const event = this.selectedEvent();
    return event ? slotsTaken(event.id, this.otherRegistrations()) : 0;
  });

  protected readonly slotsLeft = computed(() => {
    const event = this.selectedEvent();
    return event ? Math.max(0, event.capacity - this.takenSlots()) : null;
  });

  /** Emails already registered (and not cancelled) for the selected event. */
  private readonly takenEmails = computed(() => {
    const eventId = this.selectedEventId();
    const emails = new Set<string>();
    for (const registration of this.otherRegistrations()) {
      if (registration.eventId === eventId && registration.status !== 'Cancelled') {
        registration.participants.forEach((p) => emails.add(p.email.toLowerCase()));
      }
    }
    return emails;
  });

  /** Pass codes of participants who already checked in. These rows cannot be removed. */
  private readonly checkedInCodes = computed(
    () =>
      new Set(
        (this.editing()?.participants ?? []).filter((p) => p.checkedInAt).map((p) => p.passCode),
      ),
  );

  // ---------- form ----------
  protected readonly participants = new FormArray<ParticipantFormGroup>([createParticipantGroup()], {
    validators: [
      participantEmailsValidator(() => this.takenEmails()),
      withinCapacityValidator(() => this.slotsLeft()),
    ],
  });

  protected readonly form = new FormGroup({
    eventId: new FormControl<number | null>(null, { validators: [Validators.required] }),
    groupName: new FormControl('', { nonNullable: true }),
    participants: this.participants,
  });

  protected readonly participantCount = signal(1);
  protected readonly registrationType = signal<RegistrationType>('individual');
  /** Shows the "remove the other participants?" dialog. */
  protected readonly confirmingIndividual = signal(false);

  // ---------- submit state ----------
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);
  protected readonly created = signal<Registration | null>(null);

  protected readonly createdEvent = computed(() => {
    const registration = this.created();
    return registration
      ? (this.events().find((event) => event.id === registration.eventId) ?? null)
      : null;
  });

  ngOnInit(): void {
    // Picking an event changes the slots and the taken emails, so re-check the participants.
    // takeUntilDestroyed() unsubscribes automatically when the user leaves the page.
    this.form.controls.eventId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((eventId) => {
        this.selectedEventId.set(eventId === null ? null : Number(eventId));
        this.revalidate();
      });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    forkJoin({
      events: this.eventService.getAll(),
      registrations: this.registrationService.getAll(),
    }).subscribe({
      next: ({ events, registrations }) => {
        this.events.set(events);
        this.registrations.set(registrations);

        if (this.editId !== null) {
          const saved = registrations.find((r) => r.id === this.editId);
          if (!saved) {
            this.loadError.set('This registration no longer exists. It may have been deleted.');
            this.loading.set(false);
            return;
          }
          this.fillForm(saved);
        } else {
          this.preselectEventFromUrl();
          this.prefillStudent();
        }
        this.loading.set(false);
      },
      error: (error) => {
        this.loadError.set(describeHttpError(error));
        this.loading.set(false);
      },
    });
  }

  private readEditId(): number | null {
    const raw = this.route.snapshot.paramMap.get('id');
    const id = raw === null ? NaN : Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  /** Edit mode: loads a saved registration into the form, one FormArray row per participant. */
  private fillForm(saved: Registration): void {
    this.editing.set(saved);

    const type: RegistrationType = saved.type ?? (saved.participants.length > 1 ? 'group' : 'individual');
    this.registrationType.set(type);

    this.participants.clear();
    for (const person of saved.participants) {
      this.participants.push(createParticipantGroup(person));
    }
    this.participantCount.set(this.participants.length);

    const groupName = this.form.controls.groupName;
    if (type === 'group') {
      groupName.setValidators(GROUP_NAME_VALIDATORS);
      groupName.setValue(saved.groupName);
    }
    groupName.updateValueAndValidity();

    this.form.controls.eventId.setValue(saved.eventId); // also triggers revalidate()
    this.form.markAsPristine();
  }

  /** The Events page links here with ?event=3 to pre-select that event. */
  private preselectEventFromUrl(): void {
    const requested = Number(this.route.snapshot.queryParamMap.get('event'));
    const match = this.openEvents().find((event) => event.id === requested);
    if (match && this.form.controls.eventId.value === null) {
      this.form.controls.eventId.setValue(match.id);
    }
  }

  /** A signed-in student is usually Participant 1, so fill in their name and email. */
  private prefillStudent(): void {
    const session = this.auth.session();
    if (session?.role === 'student') {
      this.participants.at(0).patchValue({ fullName: session.name, email: session.email });
    }
  }

  // ---------- registration type ----------
  protected setType(type: RegistrationType): void {
    if (type === this.registrationType()) {
      return;
    }
    const othersCheckedIn = this.participants.controls.slice(1).some((row) => this.isCheckedIn(row));
    if (type === 'individual' && othersCheckedIn) {
      this.toast.error('Some participants already checked in, so this cannot become an individual registration.');
      return;
    }
    if (type === 'individual' && this.participants.length > 1) {
      this.confirmingIndividual.set(true); // ask first, see confirmIndividual()
      return;
    }
    this.applyType(type);
  }

  protected confirmIndividual(): void {
    this.confirmingIndividual.set(false);
    this.applyType('individual');
  }

  private applyType(type: RegistrationType): void {
    const groupName = this.form.controls.groupName;
    if (type === 'individual') {
      while (this.participants.length > 1) {
        this.participants.removeAt(this.participants.length - 1);
      }
      this.participantCount.set(1);
      groupName.clearValidators();
      groupName.setValue('');
    } else {
      groupName.setValidators(GROUP_NAME_VALIDATORS);
    }
    groupName.updateValueAndValidity();
    this.registrationType.set(type);
    this.revalidate();
  }

  // ---------- participant rows ----------
  protected addParticipant(): void {
    if (this.participants.length >= MAX_PARTICIPANTS) {
      return;
    }
    this.participants.push(createParticipantGroup());
    this.participantCount.set(this.participants.length);
  }

  protected removeParticipant(index: number): void {
    if (this.participants.length <= 1 || this.isCheckedIn(this.participants.at(index))) {
      return;
    }
    this.participants.removeAt(index);
    this.participantCount.set(this.participants.length);
  }

  protected isCheckedIn(group: ParticipantFormGroup): boolean {
    const code = group.controls.passCode.value;
    return code !== null && this.checkedInCodes().has(code);
  }

  protected canRemove(group: ParticipantFormGroup): boolean {
    return (
      this.registrationType() === 'group' && this.participants.length > 1 && !this.isCheckedIn(group)
    );
  }

  /** Tells a row whether its email is a duplicate or already registered. */
  protected emailIssue(group: ParticipantFormGroup): 'duplicate' | 'taken' | null {
    const email = group.controls.email.value.trim().toLowerCase();
    const errors = this.participants.errors;
    if (!email || !errors) {
      return null;
    }
    if (errors['takenEmails']?.includes(email)) {
      return 'taken';
    }
    return errors['duplicateEmails']?.includes(email) ? 'duplicate' : null;
  }

  protected isFull(event: CampusEvent): boolean {
    return slotsTaken(event.id, this.registrations()) >= event.capacity;
  }

  protected slotsLeftFor(event: CampusEvent): number {
    return Math.max(0, event.capacity - slotsTaken(event.id, this.registrations()));
  }

  // ---------- submit ----------
  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.selectedEvent()) {
      this.submitError.set('Please fix the highlighted fields, then submit again.');
      return;
    }

    this.submitError.set(null);
    this.submitting.set(true);

    // Reload the latest registrations first, so capacity and duplicate checks are up to date.
    this.registrationService.getAll().subscribe({
      next: (latest) => {
        this.registrations.set(latest);

        if (this.editId !== null) {
          const fresh = latest.find((r) => r.id === this.editId);
          if (!fresh) {
            this.failSubmit('This registration was deleted by someone else, so it cannot be saved.');
            return;
          }
          this.editing.set(fresh); // keeps check-ins made while this page was open
        }

        this.revalidate();
        if (this.form.invalid) {
          this.form.markAllAsTouched();
          this.submitError.set('Availability just changed. Please review the highlighted fields.');
          this.submitting.set(false);
          return;
        }
        if (this.editId !== null) {
          this.saveChanges();
        } else {
          this.createRegistration();
        }
      },
      error: (error) => this.failSubmit(error),
    });
  }

  /** Form rows, trimmed and tidied, ready to send to the API. */
  private cleanParticipants(): ParticipantEdit[] {
    return this.form.getRawValue().participants.map((person) => ({
      passCode: person.passCode,
      fullName: person.fullName.trim().replace(/\s+/g, ' '),
      email: person.email.trim().toLowerCase(),
      yearLevel: person.yearLevel,
      course: person.course.trim(),
    }));
  }

  private groupNameFor(people: ParticipantEdit[]): string {
    return this.registrationType() === 'individual'
      ? people[0].fullName
      : this.form.controls.groupName.value.trim();
  }

  private createRegistration(): void {
    const people = this.cleanParticipants();
    const session = this.auth.session();
    const draft: RegistrationDraft = {
      eventId: Number(this.form.controls.eventId.value),
      type: this.registrationType(),
      groupName: this.groupNameFor(people),
      createdBy: session?.role === 'student' ? session.email : '',
      participants: people.map(({ passCode, ...person }) => person),
    };

    this.registrationService.create(draft).subscribe({
      next: (registration) => {
        this.registrations.update((list) => [...list, registration]);
        this.created.set(registration);
        this.submitting.set(false);
        const count = registration.participants.length;
        this.toast.success(
          this.auth.isStudent()
            ? 'Registration submitted. Wait for the organizer to confirm it.'
            : `Registration submitted. ${count} ticket ${count === 1 ? 'pass was' : 'passes were'} created.`,
        );
      },
      error: (error) => this.failSubmit(error),
    });
  }

  private saveChanges(): void {
    const original = this.editing();
    if (!original) {
      return;
    }
    const people = this.cleanParticipants();
    const changes: RegistrationEdit = {
      type: this.registrationType(),
      groupName: this.groupNameFor(people),
      participants: people,
    };

    this.registrationService.update(original, changes).subscribe({
      next: (saved) => {
        this.submitting.set(false);
        this.form.markAsPristine();
        this.toast.success(`${saved.groupName} was updated.`);
        this.router.navigateByUrl('/registrations');
      },
      error: (error) => this.failSubmit(error),
    });
  }

  private failSubmit(error: unknown): void {
    const message = typeof error === 'string' ? error : describeHttpError(error);
    this.submitError.set(message);
    this.toast.error(message);
    this.submitting.set(false);
  }

  /** Clears the form and goes back to the empty form. */
  protected registerAnother(): void {
    this.participants.clear();
    this.participants.push(createParticipantGroup());
    this.participantCount.set(1);
    this.form.reset({ eventId: this.form.controls.eventId.value, groupName: '' });
    this.form.controls.participants.markAsPristine();
    this.prefillStudent();
    this.submitError.set(null);
    this.created.set(null);
    this.revalidate();
  }

  protected print(): void {
    window.print();
  }

  /** Re-runs the array validators (they read signals the form does not know about). */
  private revalidate(): void {
    this.participants.updateValueAndValidity();
    this.changeDetector.markForCheck();
  }
}
