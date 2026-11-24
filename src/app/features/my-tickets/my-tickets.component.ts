import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent } from '@core/models/event.model';
import {
  Participant,
  REGISTRATION_STATUSES,
  Registration,
  RegistrationStatus,
} from '@core/models/registration.model';
import { AuthService } from '@core/services/auth.service';
import { EventService } from '@core/services/event.service';
import { RegistrationService } from '@core/services/registration.service';
import { ToastService } from '@core/services/toast.service';
import { describeHttpError } from '@core/utils/http-error';
import { eventStart, isPast } from '@core/utils/stats';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingSkeletonComponent } from '@shared/components/loading-skeleton/loading-skeleton.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { StatusBadgeComponent } from '@shared/components/status-badge/status-badge.component';
import { TicketPassComponent } from '@shared/components/ticket-pass/ticket-pass.component';

/** One registration as the signed-in student sees it. */
interface MyEntry {
  registration: Registration;
  event: CampusEvent | null;
  /** True when this student submitted it (they see everyone's passes, for their group). */
  submittedByMe: boolean;
  /** The passes this student may see: all of them if they submitted it, otherwise only their own. */
  passes: Participant[];
  ended: boolean;
}

/**
 * Student dashboard. Shows every registration the student submitted or is listed in.
 * The QR ticket only appears after an organizer confirms the registration.
 */
@Component({
  selector: 'app-my-tickets',
  imports: [
    DatePipe,
    RouterLink,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    LoadingSkeletonComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    TicketPassComponent,
  ],
  templateUrl: './my-tickets.component.html',
  styleUrl: './my-tickets.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyTicketsComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);

  protected readonly statuses = REGISTRATION_STATUSES;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private readonly events = signal<CampusEvent[]>([]);
  private readonly registrations = signal<Registration[]>([]);

  protected readonly statusFilter = signal<RegistrationStatus | 'all'>('all');
  protected readonly pendingCancel = signal<MyEntry | null>(null);
  protected readonly cancelling = signal(false);
  /** The registration whose tickets are being printed (only that one gets .print-area). */
  protected readonly printingId = signal<number | null>(null);

  private readonly myEmail = computed(() => this.auth.session()?.email ?? '');

  /** All of this student's registrations: upcoming events first, then ended ones. */
  protected readonly entries = computed<MyEntry[]>(() => {
    const email = this.myEmail();
    const eventsById = new Map(this.events().map((event) => [event.id, event]));

    const mine = this.registrations()
      .map((registration) => {
        const submittedByMe = registration.createdBy === email;
        const passes = submittedByMe
          ? registration.participants
          : registration.participants.filter((p) => p.email === email);
        const event = eventsById.get(registration.eventId) ?? null;
        return { registration, event, submittedByMe, passes, ended: event ? isPast(event) : true };
      })
      .filter((entry) => entry.submittedByMe || entry.passes.length > 0);

    const time = (entry: MyEntry) => (entry.event ? eventStart(entry.event).getTime() : 0);
    return [
      ...mine.filter((e) => !e.ended).sort((a, b) => time(a) - time(b)),
      ...mine.filter((e) => e.ended).sort((a, b) => time(b) - time(a)),
    ];
  });

  protected readonly visible = computed(() => {
    const status = this.statusFilter();
    return this.entries().filter((e) => status === 'all' || e.registration.status === status);
  });

  protected readonly counts = computed(() => {
    const list = this.entries();
    return {
      all: list.length,
      Pending: list.filter((e) => e.registration.status === 'Pending').length,
      Confirmed: list.filter((e) => e.registration.status === 'Confirmed').length,
      Cancelled: list.filter((e) => e.registration.status === 'Cancelled').length,
    };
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

  /**
   * Prints one registration's tickets. The browser's print dialog also has
   * "Save as PDF", so this doubles as a download.
   */
  protected print(entry: MyEntry): void {
    this.printingId.set(entry.registration.id);
    afterNextRender(
      () => {
        window.print(); // blocks until the dialog closes
        this.printingId.set(null);
      },
      { injector: this.injector },
    );
  }

  /** Students may cancel a registration they submitted while it is still pending. */
  protected canCancel(entry: MyEntry): boolean {
    return entry.submittedByMe && entry.registration.status === 'Pending' && !entry.ended;
  }

  protected confirmCancel(): void {
    const entry = this.pendingCancel();
    if (!entry) {
      return;
    }
    this.cancelling.set(true);
    this.registrationService.updateStatus(entry.registration.id, 'Cancelled').subscribe({
      next: (updated) => {
        this.registrations.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
        this.toast.success(`${updated.groupName} was cancelled.`);
        this.pendingCancel.set(null);
        this.cancelling.set(false);
      },
      error: (error) => {
        this.toast.error(describeHttpError(error));
        this.cancelling.set(false);
      },
    });
  }
}
