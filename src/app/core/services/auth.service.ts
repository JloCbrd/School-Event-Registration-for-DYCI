import { Injectable, computed, signal } from '@angular/core';

export type Role = 'organizer' | 'student';

/** Who is using the app right now. */
export interface Session {
  role: Role;
  name: string;
  /** Students are matched to their tickets by email. Empty for organizers. */
  email: string;
}

const STORAGE_KEY = 'campuspass-session';

/**
 * Demo sign-in. There is no password and no server check: the chosen role is only
 * kept in localStorage so the right pages and buttons are shown. A real system
 * would verify the user on the server (for example with a school account).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly current = signal<Session | null>(this.readSaved());

  readonly session = this.current.asReadonly();
  readonly isOrganizer = computed(() => this.current()?.role === 'organizer');
  readonly isStudent = computed(() => this.current()?.role === 'student');

  signIn(session: Session): void {
    const clean: Session = {
      role: session.role,
      name: session.name.trim().replace(/\s+/g, ' '),
      email: session.email.trim().toLowerCase(),
    };
    this.current.set(clean);
    this.save(clean);
  }

  signOut(): void {
    this.current.set(null);
    this.save(null);
  }

  /** The first page each role sees after signing in. */
  homePath(): string {
    const session = this.current();
    if (!session) {
      return '/sign-in';
    }
    return session.role === 'organizer' ? '/dashboard' : '/my-tickets';
  }

  private readSaved(): Session | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<Session>) : null;
      if (saved && (saved.role === 'organizer' || saved.role === 'student')) {
        return { role: saved.role, name: saved.name ?? '', email: saved.email ?? '' };
      }
    } catch {
      // Blocked or broken storage: start signed out.
    }
    return null;
  }

  private save(session: Session | null): void {
    try {
      if (session) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Storage can be blocked (private mode); the session still works for this visit.
    }
  }
}
