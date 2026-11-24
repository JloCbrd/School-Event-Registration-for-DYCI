import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent, EVENT_CATEGORIES, EventCategory, EventDraft } from '@core/models/event.model';
import { Registration } from '@core/models/registration.model';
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
import { EventFormComponent } from './event-form/event-form.component';

type CategoryFilter = 'All' | EventCategory;

/** Browse, search, create, edit and delete events. */
@Component({
  selector: 'app-events',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    CapacityBarComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    EventFormComponent,
    IconComponent,
    LoadingSkeletonComponent,
    PageHeaderComponent,
  ],
  templateUrl: './events.component.html',
  styleUrl: './events.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventsComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);
  private readonly toast = inject(ToastService);
  /** Students can browse and register; only organizers create, edit and delete. */
  protected readonly auth = inject(AuthService);

  protected readonly categories: readonly CategoryFilter[] = ['All', ...EVENT_CATEGORIES];

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly events = signal<CampusEvent[]>([]);
  private readonly registrations = signal<Registration[]>([]);

  // Filters (the search box is bound with [(ngModel)])
  protected readonly search = signal('');
  protected readonly category = signal<CategoryFilter>('All');

  // Create/edit dialog
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<CampusEvent | null>(null);
  protected readonly saving = signal(false);

  // Delete dialog
  protected readonly pendingDelete = signal<CampusEvent | null>(null);
  protected readonly deleting = signal(false);

  /** Upcoming events first (soonest on top), then ended events (most recent first). */
  protected readonly visibleEvents = computed(() => {
    const term = this.search().trim().toLowerCase();
    const category = this.category();
    const matches = this.events().filter(
      (event) =>
        (category === 'All' || event.category === category) &&
        (!term || `${event.title} ${event.venue}`.toLowerCase().includes(term)),
    );
    const upcoming = sortByStart(matches.filter((event) => !isPast(event)));
    const ended = sortByStart(matches.filter((event) => isPast(event))).reverse();
    return [...upcoming, ...ended];
  });

  /** Events the signed-in student already holds a slot in (submitted it, or listed as a participant). */
  protected readonly myEventIds = computed(() => {
    const email = this.auth.isStudent() ? this.auth.session()?.email : null;
    if (!email) {
      return new Set<number>();
    }
    const mine = this.registrations().filter(
      (r) =>
        r.status !== 'Cancelled' &&
        (r.createdBy === email || r.participants.some((p) => p.email === email)),
    );
    return new Set(mine.map((r) => r.eventId));
  });

  protected readonly minCapacity = computed(() => {
    const editing = this.editing();
    return editing ? Math.max(1, this.takenFor(editing)) : 1;
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      events: this.eventService.getAll(),
      registrations: this.registrationService.getAll(),
    }).subscribe({
      next: ({ events, registrations }) => {
        this.events.set(events);
        this.registrations.set(registrations);
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(describeHttpError(error));
        this.loading.set(false);
      },
    });
  }

  protected takenFor(event: CampusEvent): number {
    return slotsTaken(event.id, this.registrations());
  }

  protected isFull(event: CampusEvent): boolean {
    return this.takenFor(event) >= event.capacity;
  }

  protected hasEnded(event: CampusEvent): boolean {
    return isPast(event);
  }

  // ---------- create / edit ----------
  protected openCreate(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(event: CampusEvent): void {
    this.editing.set(event);
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
    this.saving.set(false);
  }

  protected saveEvent(draft: EventDraft): void {
    const current = this.editing();
    this.saving.set(true);

    const request = current
      ? this.eventService.update(current.id, draft)
      : this.eventService.create(draft);

    request.subscribe({
      next: (saved) => {
        this.events.update((list) =>
          current ? list.map((event) => (event.id === saved.id ? saved : event)) : [...list, saved],
        );
        this.toast.success(current ? 'Event updated.' : 'Event created.');
        this.closeForm();
      },
      error: (error) => {
        this.toast.error(describeHttpError(error));
        this.saving.set(false);
      },
    });
  }

  // ---------- delete ----------
  protected requestDelete(event: CampusEvent): void {
    const count = this.registrations().filter((r) => r.eventId === event.id).length;
    if (count > 0) {
      this.toast.error(
        `"${event.title}" has ${count} ${count === 1 ? 'registration' : 'registrations'}, so it cannot be deleted. Remove those registrations first.`,
      );
      return;
    }
    this.pendingDelete.set(event);
  }

  protected confirmDelete(): void {
    const event = this.pendingDelete();
    if (!event) {
      return;
    }
    this.deleting.set(true);
    this.eventService.remove(event.id).subscribe({
      next: () => {
        this.events.update((list) => list.filter((item) => item.id !== event.id));
        this.toast.success('Event deleted.');
        this.pendingDelete.set(null);
        this.deleting.set(false);
      },
      error: (error) => {
        this.toast.error(describeHttpError(error));
        this.deleting.set(false);
      },
    });
  }
}
