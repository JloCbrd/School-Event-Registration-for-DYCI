import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, input, signal } from '@angular/core';
import { toDataURL } from 'qrcode';

import { CampusEvent } from '@core/models/event.model';
import { Participant, Registration } from '@core/models/registration.model';

/** The digital ticket for one participant. The QR code contains the pass code. */
@Component({
  selector: 'app-ticket-pass',
  imports: [DatePipe],
  templateUrl: './ticket-pass.component.html',
  styleUrl: './ticket-pass.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TicketPassComponent {
  readonly participant = input.required<Participant>();
  readonly registration = input.required<Registration>();
  readonly event = input.required<CampusEvent>();

  protected readonly qrImage = signal('');

  constructor() {
    effect(() => {
      const passCode = this.participant().passCode;
      toDataURL(passCode, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 240,
        color: { dark: '#0b1245', light: '#ffffff' },
      })
        .then((url) => this.qrImage.set(url))
        .catch(() => this.qrImage.set(''));
    });
  }
}
