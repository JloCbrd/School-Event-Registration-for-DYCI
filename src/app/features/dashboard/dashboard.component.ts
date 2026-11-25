import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent } from '@core/models/event.model';
import { REGISTRATION_STATUSES, Registration } from '@core/models/registration.model';
import { EventService } from '@core/services/event.service';
import { RegistrationService } from '@core/services/registration.service';
import { describeHttpError } from '@core/utils/http-error';
import {
  CapacityLevel,
  capacityLevel,
  countParticipants,
  isPast,
  slotsTaken,
  sortByStart,
  startsLabel,
} from '@core/utils/stats';
import { CapacityBarComponent } from '@shared/components/capacity-bar/capacity-bar.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingSkeletonComponent } from '@shared/components/loading-skeleton/loading-skeleton.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '@shared/components/status-badge/status-badge.component';

/** Slots for one event. Slots are never added across events: each event has its own limit. */
interface EventSlots {
  event: CampusEvent;
  taken: number;
  left: number;
  level: CapacityLevel;
}

/** Overview page: key numbers, the next event, status breakdown, and recent activity. */
@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    RouterLink,
    CapacityBarComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    LoadingSkeletonComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private readonly events = signal<CampusEvent[]>([]);
  private readonly registrations = signal<Registration[]>([]);

  protected readonly upcoming = computed(() =>
    sortByStart(this.events().filter((event) => !isPast(event))),
  );

  protected readonly nextEvent = computed(() => this.upcoming()[0] ?? null);

  protected readonly eventSlots = computed<EventSlots[]>(() => {
    const registrations = this.registrations();
    return this.upcoming().map((event) => {
      const taken = slotsTaken(event.id, registrations);
      return {
        event,
        taken,
        left: Math.max(0, event.capacity - taken),
        level: capacityLevel(taken, event.capacity),
      };
    });
  });

  /*
   * We used to show one "Slots left" total for all events. It looked like free space
   * even when the event a student wanted was already full, so the dashboard now
   * counts full and almost-full events instead.
   */
  protected readonly stats = computed(() => {
    const registrations = this.registrations();
    const slots = this.eventSlots();
    return {
      upcomingEvents: slots.length,
      registrations: registrations.length,
      participants: countParticipants(registrations),
      fullEvents: slots.filter((s) => s.level === 'full').length,
      almostFull: slots.filter((s) => s.level === 'almost').length,
    };
  });

  /** Count and share of registrations per status, for the segmented bar. */
  protected readonly statusBreakdown = computed(() => {
    const registrations = this.registrations();
    return REGISTRATION_STATUSES.map((status) => {
      const count = registrations.filter((r) => r.status === status).length;
      return { status, count, share: registrations.length ? (count / registrations.length) * 100 : 0 };
    });
  });

  protected readonly recentRegistrations = computed(() =>
    [...this.registrations()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5),
  );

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

  protected startsIn(event: CampusEvent): string {
    return startsLabel(event);
  }

  protected eventTitle(eventId: number): string {
    return this.events().find((event) => event.id === eventId)?.title ?? 'Deleted event';
  }
}
