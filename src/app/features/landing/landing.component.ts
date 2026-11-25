import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { CampusEvent } from '@core/models/event.model';
import { Participant, Registration } from '@core/models/registration.model';
import { EventService } from '@core/services/event.service';
import { RegistrationService } from '@core/services/registration.service';
import { ThemeService } from '@core/services/theme.service';
import { isPast, slotsTaken, sortByStart, startsLabel } from '@core/utils/stats';
import { CapacityBarComponent } from '@shared/components/capacity-bar/capacity-bar.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { IconName } from '@shared/components/icon/icon-paths';
import { TicketPassComponent } from '@shared/components/ticket-pass/ticket-pass.component';

interface Feature {
  icon: IconName;
  title: string;
  text: string;
}

/**
 * Public home page, shown before sign-in. It explains what CampusPass does and
 * shows live numbers and the next events straight from the API, so visitors see
 * the real system, not just a brochure. If the API is down, those parts hide
 * and the rest of the page still works.
 */
@Component({
  selector: 'app-landing',
  imports: [DatePipe, RouterLink, CapacityBarComponent, IconComponent, TicketPassComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingComponent implements OnInit {
  private readonly eventService = inject(EventService);
  private readonly registrationService = inject(RegistrationService);
  protected readonly theme = inject(ThemeService);

  protected readonly year = new Date().getFullYear();

  // ---------- live data ----------
  /** 'error' hides the live parts; the rest of the page does not need the API. */
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly events = signal<CampusEvent[]>([]);
  private readonly registrations = signal<Registration[]>([]);

  private readonly active = computed(() =>
    this.registrations().filter((r) => r.status !== 'Cancelled'),
  );

  protected readonly upcoming = computed(() =>
    sortByStart(this.events().filter((event) => !isPast(event))),
  );

  protected readonly stats = computed(() => {
    const people = this.active().flatMap((r) => r.participants);
    return {
      upcoming: this.upcoming().length,
      registered: people.length,
      checkedIn: people.filter((p) => p.checkedInAt).length,
    };
  });

  /** The next three events, each with its own slot count (never added together). */
  protected readonly nextEvents = computed(() =>
    this.upcoming()
      .slice(0, 3)
      .map((event) => ({ event, taken: slotsTaken(event.id, this.registrations()) })),
  );

  // ---------- sample ticket for the hero ----------
  protected readonly sampleEvent: CampusEvent = {
    id: 0,
    title: 'Tech Talk: Building Web Apps with Angular',
    category: 'Tech',
    date: '2026-12-04',
    time: '09:00',
    venue: 'Computer Laboratory 2',
    capacity: 40,
    description: '',
  };

  protected readonly sampleParticipant: Participant = {
    passCode: 'CP-0042',
    fullName: 'Maria Manalo',
    email: 'maria.manalo@example.com',
    yearLevel: '3rd Year',
    course: 'BSIT',
    checkedInAt: null,
  };

  protected readonly sampleRegistration: Registration = {
    id: 0,
    eventId: 0,
    groupName: 'BSIT 3A',
    type: 'group',
    status: 'Confirmed',
    createdAt: '2026-11-20T08:00:00.000Z',
    participants: [this.sampleParticipant],
  };

  // ---------- copy ----------
  protected readonly features: readonly Feature[] = [
    {
      icon: 'users',
      title: 'Register a whole group',
      text: 'One form for 1 to 10 people. Duplicate emails and full events are caught before you submit.',
    },
    {
      icon: 'ticket',
      title: 'QR ticket for everyone',
      text: 'Each participant gets a pass code and a QR ticket once an organizer confirms the registration.',
    },
    {
      icon: 'scan',
      title: 'Scan to check in',
      text: 'Organizers scan the QR with a laptop camera. Two beeps and the student is in.',
    },
    {
      icon: 'calendar',
      title: 'Real slot limits',
      text: 'Every event keeps its own count, so an event can never take more people than the venue holds.',
    },
    {
      icon: 'clipboard',
      title: 'Confirm in bulk',
      text: 'Tick the pending registrations and confirm them in one click. Export the list to CSV anytime.',
    },
    {
      icon: 'dashboard',
      title: 'See it at a glance',
      text: 'The dashboard shows full events, slots left per event, and who already checked in.',
    },
  ];

  protected readonly steps = [
    { who: 'Student', title: 'Register', text: 'Sign in with your email and register yourself or your group.' },
    { who: 'Organizer', title: 'Confirm', text: 'Staff review the list and confirm the registration.' },
    { who: 'Student', title: 'Get your QR', text: 'Your ticket and pass code appear in My tickets.' },
    { who: 'Organizer', title: 'Scan', text: 'Show the QR at the entrance. Checked in, done.' },
  ];

  protected readonly faqs = [
    {
      q: 'Do I need a password?',
      a: 'Not in this version. Students sign in with their name and email, and organizers choose the organizer role. A school deployment would use school accounts.',
    },
    {
      q: 'Can I register my whole class at once?',
      a: 'Yes. Choose Group, add up to 10 participants, and submit once. Every person still gets their own pass code.',
    },
    {
      q: 'When do I get my QR ticket?',
      a: 'As soon as an organizer confirms your registration. It appears in My tickets, and you can print it or save it as a PDF.',
    },
    {
      q: 'What happens when an event is full?',
      a: 'Each event has its own slot limit. When it runs out, the form will not accept more participants for that event.',
    },
  ];

  ngOnInit(): void {
    forkJoin({
      events: this.eventService.getAll(),
      registrations: this.registrationService.getAll(),
    }).subscribe({
      next: ({ events, registrations }) => {
        this.events.set(events);
        this.registrations.set(registrations);
        this.status.set('ready');
      },
      // The landing page still works without the API; the live sections just stay hidden.
      error: () => this.status.set('error'),
    });
  }

  /**
   * Scrolls to a section without changing the URL. A plain href="#features"
   * makes the router run, and our router setting (scroll to top on every
   * navigation) jumped the page straight back up.
   */
  protected scrollTo(event: Event, id: string): void {
    event.preventDefault();
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }

  protected startsIn(event: CampusEvent): string {
    return startsLabel(event);
  }
}