import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AuthService } from '@core/services/auth.service';
import { RegistrationService } from '@core/services/registration.service';
import { ThemeService } from '@core/services/theme.service';
import { IconComponent } from '@shared/components/icon/icon.component';
import { IconName } from '@shared/components/icon/icon-paths';
import { ToastContainerComponent } from '@shared/components/toast-container/toast-container.component';

interface NavLink {
  path: string;
  label: string;
  icon: IconName;
  /** Show the pending-registrations counter next to this link. */
  showPending?: boolean;
}

const ORGANIZER_LINKS: readonly NavLink[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { path: '/events', label: 'Events', icon: 'calendar' },
  { path: '/register', label: 'Register', icon: 'ticket' },
  { path: '/registrations', label: 'Registrations', icon: 'clipboard', showPending: true },
  { path: '/check-in', label: 'Check-in', icon: 'check-circle' },
];

const STUDENT_LINKS: readonly NavLink[] = [
  { path: '/my-tickets', label: 'My tickets', icon: 'ticket' },
  { path: '/events', label: 'Events', icon: 'calendar' },
  { path: '/register', label: 'Register', icon: 'plus' },
];

/**
 * App shell: sidebar navigation (a drawer on small screens), page outlet, and toasts.
 * The sidebar only appears after sign-in, and its links depend on the role.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, ToastContainerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeMenu()' },
})
export class AppComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  protected readonly pendingCount = inject(RegistrationService).pendingCount;
  private readonly router = inject(Router);
  protected readonly menuOpen = signal(false);

  protected readonly links = computed(() =>
    this.auth.isOrganizer() ? ORGANIZER_LINKS : this.auth.isStudent() ? STUDENT_LINKS : [],
  );

  constructor() {
    // Load the badge as soon as an organizer signs in (pages keep it fresh after that).
    const registrations = inject(RegistrationService);
    effect(() => {
      if (this.auth.isOrganizer()) {
        untracked(() => registrations.refreshPendingCount());
      }
    });
  }

  signOut(): void {
    this.closeMenu();
    this.auth.signOut();
    this.router.navigateByUrl('/sign-in');
  }

  openMenu(): void {
    this.menuOpen.set(true);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }
}
