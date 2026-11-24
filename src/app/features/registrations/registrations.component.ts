import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent } from '@core/models/event.model';
import {
  REGISTRATION_STATUSES,
  Registration,
  RegistrationStatus,
} from '@core/models/registration.model';
import { EventService } from '@core/services/event.service';
import { RegistrationService } from '@core/services/registration.service';
import { ToastService } from '@core/services/toast.service';
import { downloadCsv } from '@core/utils/csv';
import { describeHttpError } from '@core/utils/http-error';
import { checkedInCount, countParticipants, slotsTaken, sortByStart, todayIso } from '@core/utils/stats';
import { ConfirmDialogComponent } from '@shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingSkeletonComponent } from '@shared/components/loading-skeleton/loading-skeleton.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { RegistrationDetailComponent } from './registration-detail/registration-detail.component';

const PAGE_SIZE = 10;

/** Review every registration: search, filter, change status, view tickets, export, delete. */
@Component({
  selector: 'app-registrations',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ConfirmDialogComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    LoadingSkeletonComponent,
    PageHeaderComponent,
    RegistrationDetailComponent,
  ],
  templateUrl: './registrations.component.html',
  styleUrl: './registrations.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegistrationsComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);
  private readonly toast = inject(ToastService);

  protected readonly statuses = REGISTRATION_STATUSES;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private readonly events = signal<CampusEvent[]>([]);
  protected readonly registrations = signal<Registration[]>([]);

  // Filters (bound with [(ngModel)])
  protected readonly search = signal('');
  protected readonly eventFilter = signal<number | 'all'>('all');
  protected readonly statusFilter = signal<RegistrationStatus | 'all'>('all');

  protected readonly updatingId = signal<number | null>(null);
  protected readonly detailId = signal<number | null>(null);
  protected readonly pendingDelete = signal<Registration | null>(null);
  protected readonly deleting = signal(false);

  /** Cancelling frees every slot of a group, so it gets a confirmation first. */
  protected readonly pendingCancel = signal<Registration | null>(null);

  /** Any filter change sends the user back to page 1 and clears the checkboxes. */
  private readonly filterKey = computed(
    () => `${this.search()}|${this.eventFilter()}|${this.statusFilter()}`,
  );
  protected readonly page = linkedSignal({ source: this.filterKey, computation: () => 1 });
  protected readonly selectedIds = linkedSignal<string, ReadonlySet<number>>({
    source: this.filterKey,
    computation: () => new Set<number>(),
  });
  protected readonly confirmingSelected = signal(false);

  protected readonly eventsById = computed(
    () => new Map(this.events().map((event) => [event.id, event])),
  );

  /** Events in the filter dropdown, in date order. */
  protected readonly eventOptions = computed(() => sortByStart(this.events()));

  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const eventId = this.eventFilter();
    const status = this.statusFilter();

    return this.registrations()
      .filter(
        (registration) =>
          (eventId === 'all' || registration.eventId === eventId) &&
          (status === 'all' || registration.status === status) &&
          (!term || this.matches(registration, term)),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

  // ---------- pagination ----------
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)),
  );

  /** Clamped, so deleting the last row of the last page does not leave an empty page. */
  protected readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));

  protected readonly paged = computed(() => {
    const start = (this.currentPage() - 1) * PAGE_SIZE;
    return this.filtered().slice(start, start + PAGE_SIZE);
  });

  protected readonly pageNumbers = computed(() =>
    Array.from({ length: this.pageCount() }, (_, index) => index + 1),
  );

  protected readonly range = computed(() => {
    const total = this.filtered().length;
    const from = total === 0 ? 0 : (this.currentPage() - 1) * PAGE_SIZE + 1;
    return { from, to: from + this.paged().length - 1, total };
  });

  // ---------- bulk confirm ----------
  /** Selected rows that are still pending (a row confirmed elsewhere drops out by itself). */
  protected readonly selectedPending = computed(() =>
    this.registrations().filter((r) => this.selectedIds().has(r.id) && r.status === 'Pending'),
  );

  private readonly pendingOnPage = computed(() =>
    this.paged().filter((r) => r.status === 'Pending'),
  );

  protected readonly pageFullySelected = computed(() => {
    const rows = this.pendingOnPage();
    return rows.length > 0 && rows.every((r) => this.selectedIds().has(r.id));
  });

  protected readonly pagePartlySelected = computed(
    () => !this.pageFullySelected() && this.pendingOnPage().some((r) => this.selectedIds().has(r.id)),
  );

  protected readonly hasPendingOnPage = computed(() => this.pendingOnPage().length > 0);

  /** Totals for what is currently shown. */
  protected readonly totals = computed(() => {
    const rows = this.filtered();
    return {
      registrations: rows.length,
      participants: countParticipants(rows),
      pending: rows.filter((r) => r.status === 'Pending').length,
      confirmed: rows.filter((r) => r.status === 'Confirmed').length,
    };
  });

  protected readonly filtersActive = computed(
    () => this.search().trim() !== '' || this.eventFilter() !== 'all' || this.statusFilter() !== 'all',
  );

  protected readonly detail = computed(() => {
    const registration = this.registrations().find((r) => r.id === this.detailId());
    const event = registration ? this.eventsById().get(registration.eventId) : undefined;
    return registration && event ? { registration, event } : null;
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

  private matches(registration: Registration, term: string): boolean {
    const eventTitle = this.eventsById().get(registration.eventId)?.title ?? '';
    const text = [
      registration.groupName,
      eventTitle,
      ...registration.participants.flatMap((p) => [p.fullName, p.email, p.passCode]),
    ]
      .join(' ')
      .toLowerCase();
    return text.includes(term);
  }

  protected eventTitle(eventId: number): string {
    return this.eventsById().get(eventId)?.title ?? 'Deleted event';
  }

  protected checkedIn(registration: Registration): number {
    return checkedInCount(registration);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.eventFilter.set('all');
    this.statusFilter.set('all');
  }

  // ---------- pagination ----------
  protected goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
  }

  // ---------- selection ----------
  protected isSelected(id: number): boolean {
    return this.selectedIds().has(id);
  }

  protected toggleSelected(id: number, checked: boolean): void {
    this.selectedIds.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  protected togglePage(checked: boolean): void {
    const ids = this.pendingOnPage().map((r) => r.id);
    this.selectedIds.update((current) => {
      const next = new Set(current);
      ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
      return next;
    });
  }

  protected clearSelection(): void {
    this.selectedIds.set(new Set());
  }

  /** Confirms every selected pending registration in one go (one PATCH each, sent together). */
  protected confirmSelected(): void {
    const targets = this.selectedPending();
    if (targets.length === 0 || this.confirmingSelected()) {
      return;
    }
    this.confirmingSelected.set(true);

    forkJoin(targets.map((r) => this.registrationService.updateStatus(r.id, 'Confirmed'))).subscribe({
      next: (updated) => {
        updated.forEach((r) => this.replace(r));
        this.clearSelection();
        this.confirmingSelected.set(false);
        const people = countParticipants(updated);
        this.toast.success(
          `${updated.length} ${updated.length === 1 ? 'registration' : 'registrations'} confirmed (${people} ${people === 1 ? 'person' : 'people'}).`,
        );
      },
      error: (error) => {
        // Some may have saved before the failure, so reload to show the real state.
        this.confirmingSelected.set(false);
        this.toast.error(describeHttpError(error));
        this.load();
      },
    });
  }

  // ---------- change status ----------
  protected changeStatus(registration: Registration, domEvent: Event): void {
    const select = domEvent.target as HTMLSelectElement;
    const status = select.value as RegistrationStatus;

    // The dropdown always shows the saved status; it moves once the API agrees.
    select.value = registration.status;
    if (status === registration.status) {
      return;
    }
    if (status === 'Cancelled') {
      this.pendingCancel.set(registration);
      return;
    }
    this.saveStatus(registration, status);
  }

  protected confirmCancel(): void {
    const registration = this.pendingCancel();
    if (registration) {
      this.saveStatus(registration, 'Cancelled', () => this.pendingCancel.set(null));
    }
  }

  private saveStatus(registration: Registration, status: RegistrationStatus, done?: () => void): void {
    // Reopening a cancelled registration takes its slots back, so make sure they are still free.
    if (registration.status === 'Cancelled') {
      const event = this.eventsById().get(registration.eventId);
      const needed = registration.participants.length;
      if (event && slotsTaken(event.id, this.registrations()) + needed > event.capacity) {
        this.toast.error(
          `"${event.title}" no longer has ${needed} free slots, so this registration cannot be reopened.`,
        );
        return;
      }
    }

    this.updatingId.set(registration.id);
    this.registrationService.updateStatus(registration.id, status).subscribe({
      next: (updated) => {
        this.replace(updated);
        this.updatingId.set(null);
        done?.();
        this.toast.success(`${registration.groupName} is now ${status.toLowerCase()}.`);
      },
      error: (error) => {
        this.updatingId.set(null);
        this.toast.error(describeHttpError(error));
      },
    });
  }

  private replace(updated: Registration): void {
    this.registrations.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
  }

  // ---------- delete ----------
  protected confirmDelete(): void {
    const registration = this.pendingDelete();
    if (!registration) {
      return;
    }
    this.deleting.set(true);
    this.registrationService.remove(registration.id).subscribe({
      next: () => {
        this.registrations.update((list) => list.filter((r) => r.id !== registration.id));
        this.toast.success(`${registration.groupName} was deleted.`);
        this.pendingDelete.set(null);
        this.deleting.set(false);
      },
      error: (error) => {
        this.toast.error(describeHttpError(error));
        this.deleting.set(false);
      },
    });
  }

  // ---------- export ----------
  protected exportCsv(): void {
    const rows = this.filtered().flatMap((registration) =>
      registration.participants.map((person) => [
        this.eventTitle(registration.eventId),
        registration.groupName,
        registration.status,
        person.passCode,
        person.fullName,
        person.email,
        person.yearLevel,
        person.course,
        person.checkedInAt ?? '',
      ]),
    );
    downloadCsv(
      `campuspass-registrations-${todayIso()}.csv`,
      ['Event', 'Group', 'Status', 'Pass code', 'Name', 'Email', 'Year level', 'Course', 'Checked in at'],
      rows,
    );
    this.toast.success(`Exported ${rows.length} participants.`);
  }
}
