import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { RegistrationStatus } from '@core/models/registration.model';
import { IconComponent } from '../icon/icon.component';

/** Color-coded label for a registration status. */
@Component({
  selector: 'app-status-badge',
  imports: [IconComponent],
  templateUrl: './status-badge.component.html',
  styleUrl: './status-badge.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  readonly status = input.required<RegistrationStatus>();
}
