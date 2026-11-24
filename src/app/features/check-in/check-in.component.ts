import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent } from '@core/models/event.model';
import { Participant, Registration } from '@core/models/registration.model';
import { EventService } from '@core/services/event.service';
import { RegistrationService } from '@core/services/registration.service';
import { ToastService } from '@core/services/toast.service';
import { describeHttpError } from '@core/utils/http-error';
import { Cue, playCue } from '@core/utils/feedback-sound';
import { normalizePassCode } from '@core/utils/pass-code';
import { isPast, sortByStart } from '@core/utils/stats';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingSkeletonComponent } from '@shared/components/loading-skeleton/loading-skeleton.component';
import { PageHeaderComponent } from '@shared/components/page-header/page-header.component';
import { QrScannerComponent } from '@shared/components/qr-scanner/qr-scanner.component';

type Outcome = 'idle' | 'success' | 'already' | 'blocked' | 'not-found';

/** Which beep goes with which result. */
const CUES: Record<Exclude<Outcome, 'idle'>, Cue> = {
  success: 'success',
  already: 'warning',
  blocked: 'warning',
  'not-found': 'error',
};

const SOUND_KEY = 'campuspass-checkin-sound';

/** The person a pass code belongs to. */
interface Match {
  participant: Participant;
  registration: Registration;
  event: CampusEvent | null;
}

/** Entrance desk: type a pass code or scan the QR code with the camera to mark someone as present. */
@Component({
  selector: 'app-check-in',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ErrorStateComponent,
    IconComponent,
    LoadingSkeletonComponent,
    PageHeaderComponent,
    QrScannerComponent,
  ],
  templateUrl: './check-in.component.html',
  styleUrl: './check-in.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckInComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);

  private readonly codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');
  private readonly resultBox = viewChild<ElementRef<HTMLElement>>('resultBox');

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  private readonly events = signal<CampusEvent[]>([]);
  private readonly registrations = signal<Registration[]>([]);

  /** What the user typed (bound with [(ngModel)]). */
  protected readonly code = signal('');
  protected readonly busy = signal(false);
  protected readonly outcome = signal<Outcome>('idle');
  protected readonly match = signal<Match | null>(null);
  protected readonly searchedCode = signal('');
  /** True while the camera scanner is open. */
  protected readonly scannerOpen = signal(false);
  protected readonly soundOn = signal(this.readSoundSetting());

  /** Attendance per event: checked-in vs. confirmed participants. Upcoming events first. */
  protected readonly attendance = computed(() => {
    const rows = this.events()
      .map((event) => {
        const confirmed = this.registrations().filter(
          (r) => r.eventId === event.id && r.status === 'Confirmed',
        );
        const expected = confirmed.reduce((total, r) => total + r.participants.length, 0);
        const present = confirmed.reduce(
          (total, r) => total + r.participants.filter((p) => p.checkedInAt).length,
          0,
        );
        return { event, expected, present, percent: expected ? (present / expected) * 100 : 0 };
      })
      .filter((row) => row.expected > 0);

    const upcoming = sortByStart(rows.map((r) => r.event).filter((e) => !isPast(e)));
    const ended = sortByStart(rows.map((r) => r.event).filter((e) => isPast(e))).reverse();
    return [...upcoming, ...ended].map((event) => rows.find((row) => row.event.id === event.id)!);
  });

  protected readonly recentCheckIns = computed(() =>
    this.registrations()
      .filter((r) => r.status === 'Confirmed')
      .flatMap((registration) =>
        registration.participants
          .filter((p) => p.checkedInAt)
          .map((participant) => ({ participant, registration })),
      )
      .sort((a, b) => b.participant.checkedInAt!.localeCompare(a.participant.checkedInAt!))
      .slice(0, 6),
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
        this.focusInput();
      },
      error: (error) => {
        this.error.set(describeHttpError(error));
        this.loading.set(false);
      },
    });
  }

  protected eventTitle(eventId: number): string {
    return this.events().find((event) => event.id === eventId)?.title ?? 'Deleted event';
  }

  // ---------- feedback ----------
  protected toggleSound(): void {
    this.soundOn.update((on) => !on);
    try {
      localStorage.setItem(SOUND_KEY, this.soundOn() ? 'on' : 'off');
    } catch {
      // Not saved, but the toggle still works for this visit.
    }
  }

  private readSoundSetting(): boolean {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  }

  /** Sets the result, then beeps and pops the result card so staff notice it from afar. */
  private show(outcome: Outcome): void {
    this.outcome.set(outcome);
    if (outcome === 'idle') {
      return;
    }
    if (this.soundOn()) {
      playCue(CUES[outcome]);
    }
    afterNextRender(() => this.flashResult(), { injector: this.injector });
  }

  private flashResult(): void {
    const card = this.resultBox()?.nativeElement.querySelector<HTMLElement>('.result__card');
    if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    // The ring colour comes from CSS (--flash on each result kind), so it follows light/dark mode.
    const ring = getComputedStyle(card).getPropertyValue('--flash').trim() || 'transparent';
    card.animate(
      [
        { transform: 'scale(0.96)', boxShadow: `0 0 0 0 ${ring}` },
        { transform: 'scale(1.015)', boxShadow: `0 0 0 10px ${ring}`, offset: 0.35 },
        { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
      ],
      { duration: 650, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }

  // ---------- camera ----------
  /** The QR code holds the pass code, so a scan runs the same check-in as typing. */
  protected onScanned(passCode: string): void {
    this.code.set(passCode);
    this.checkIn();
  }

  protected closeScanner(): void {
    this.scannerOpen.set(false);
    this.focusInput();
  }

  // ---------- check in ----------
  protected checkIn(): void {
    const code = normalizePassCode(this.code());
    if (!code || this.busy()) {
      return;
    }
    this.searchedCode.set(code);

    const found = this.findParticipant(code);
    if (!found) {
      this.match.set(null);
      this.show('not-found');
      this.focusInput(true);
      return;
    }

    this.match.set(found);
    if (found.registration.status !== 'Confirmed') {
      this.show('blocked');
      this.focusInput(true);
      return;
    }
    if (found.participant.checkedInAt) {
      this.show('already');
      this.focusInput(true);
      return;
    }
    this.saveCheckIn(found, new Date().toISOString(), 'success');
  }

  protected undo(): void {
    const current = this.match();
    if (!current || this.busy()) {
      return;
    }
    this.saveCheckIn(current, null, 'idle');
  }

  private findParticipant(code: string): Match | null {
    for (const registration of this.registrations()) {
      const participant = registration.participants.find((p) => p.passCode === code);
      if (participant) {
        const event = this.events().find((e) => e.id === registration.eventId) ?? null;
        return { participant, registration, event };
      }
    }
    return null;
  }

  /** Saves the check-in time (or clears it when undoing) for one participant. */
  private saveCheckIn(target: Match, checkedInAt: string | null, nextOutcome: Outcome): void {
    const participants = target.registration.participants.map((p) =>
      p.passCode === target.participant.passCode ? { ...p, checkedInAt } : p,
    );

    this.busy.set(true);
    this.registrationService.saveParticipants(target.registration.id, participants).subscribe({
      next: (saved) => {
        this.registrations.update((list) => list.map((r) => (r.id === saved.id ? saved : r)));
        const participant = saved.participants.find((p) => p.passCode === target.participant.passCode)!;
        this.match.set({ participant, registration: saved, event: target.event });
        this.show(nextOutcome);
        this.code.set('');
        this.busy.set(false);
        if (checkedInAt === null) {
          this.match.set(null);
          this.toast.info(`Check-in undone for ${participant.fullName}.`);
        } else {
          this.toast.success(`${participant.fullName} checked in.`);
        }
        this.focusInput();
      },
      error: (error) => {
        this.toast.error(describeHttpError(error));
        this.busy.set(false);
      },
    });
  }

  /** Puts the cursor back in the box so the next code can be typed right away. */
  private focusInput(selectText = false): void {
    if (this.scannerOpen()) {
      return; // do not pop up the phone keyboard while the camera is in use
    }
    afterNextRender(
      () => {
        const input = this.codeInput()?.nativeElement;
        input?.focus();
        if (selectText) {
          input?.select();
        }
      },
      { injector: this.injector },
    );
  }
}
