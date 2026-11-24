import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { CampusEvent } from '@core/models/event.model';
import { Registration } from '@core/models/registration.model';
import { checkedInCount } from '@core/utils/stats';
import { IconComponent } from '@shared/components/icon/icon.component';
import { ModalComponent } from '@shared/components/modal/modal.component';
import { StatusBadgeComponent } from '@shared/components/status-badge/status-badge.component';
import { TicketPassComponent } from '@shared/components/ticket-pass/ticket-pass.component';

/** Shows one registration: who is on it, who checked in, and each person's ticket. */
@Component({
  selector: 'app-registration-detail',
  imports: [DatePipe, IconComponent, ModalComponent, StatusBadgeComponent, TicketPassComponent],
  templateUrl: './registration-detail.component.html',
  styleUrl: './registration-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegistrationDetailComponent {
  readonly registration = input.required<Registration>();
  readonly event = input.required<CampusEvent>();
  readonly closed = output<void>();

  /** Pass code of the participant whose ticket is open (one at a time). */
  protected readonly openTicket = signal<string | null>(null);

  protected checkedIn(): number {
    return checkedInCount(this.registration());
  }

  protected toggleTicket(passCode: string): void {
    this.openTicket.update((current) => (current === passCode ? null : passCode));
  }
}
