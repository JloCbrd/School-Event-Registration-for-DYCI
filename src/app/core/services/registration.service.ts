import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, switchMap, tap } from 'rxjs';

import { API_URL } from '../api.config';
import {
  Participant,
  Registration,
  RegistrationDraft,
  RegistrationEdit,
  RegistrationStatus,
} from '../models/registration.model';
import { formatPassCode, nextPassNumber } from '../utils/pass-code';

/** All HTTP calls for registrations (one registration holds many participants). */
@Injectable({ providedIn: 'root' })
export class RegistrationService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/registrations`;

  private readonly pending = signal<number | null>(null);
  /** How many registrations wait for an organizer. Drives the sidebar badge. */
  readonly pendingCount = this.pending.asReadonly();

  getAll(): Observable<Registration[]> {
    return this.http
      .get<Registration[]>(this.url)
      .pipe(tap((list) => this.pending.set(list.filter((r) => r.status === 'Pending').length)));
  }

  /** Asks json-server for pending ones only (GET /registrations?status=Pending). */
  refreshPendingCount(): void {
    this.http.get<Registration[]>(this.url, { params: { status: 'Pending' } }).subscribe({
      next: (list) => this.pending.set(list.length),
      error: () => this.pending.set(null), // the badge just hides; pages show their own errors
    });
  }

  /**
   * Saves a new registration. Pass codes are created here, from the latest
   * data on the server, so two registrations can never receive the same code.
   */
  create(draft: RegistrationDraft): Observable<Registration> {
    return this.getAll().pipe(
      switchMap((existing) => {
        const firstNumber = nextPassNumber(existing);
        const participants: Participant[] = draft.participants.map((person, index) => ({
          ...person,
          passCode: formatPassCode(firstNumber + index),
          checkedInAt: null,
        }));
        const body: Omit<Registration, 'id'> = {
          eventId: draft.eventId,
          groupName: draft.groupName,
          type: draft.type,
          status: 'Pending',
          createdAt: new Date().toISOString(),
          createdBy: draft.createdBy,
          participants,
        };
        return this.http.post<Registration>(this.url, body);
      }),
      tap(() => this.refreshPendingCount()),
    );
  }

  /**
   * Saves an edited registration (PUT replaces the whole record).
   * Participants that already existed keep their pass code and check-in time;
   * newly added participants get the next free pass codes.
   */
  update(original: Registration, changes: RegistrationEdit): Observable<Registration> {
    return this.getAll().pipe(
      switchMap((existing) => {
        let nextNumber = nextPassNumber(existing);
        const saved = new Map(original.participants.map((p) => [p.passCode, p]));

        const participants: Participant[] = changes.participants.map(({ passCode, ...person }) => {
          const previous = passCode ? saved.get(passCode) : undefined;
          return previous
            ? { ...person, passCode: previous.passCode, checkedInAt: previous.checkedInAt }
            : { ...person, passCode: formatPassCode(nextNumber++), checkedInAt: null };
        });

        const body: Registration = {
          ...original,
          groupName: changes.groupName,
          type: changes.type,
          participants,
        };
        return this.http.put<Registration>(`${this.url}/${original.id}`, body);
      }),
      tap(() => this.refreshPendingCount()),
    );
  }

  getById(id: number): Observable<Registration> {
    return this.http.get<Registration>(`${this.url}/${id}`);
  }

  updateStatus(id: number, status: RegistrationStatus): Observable<Registration> {
    return this.http
      .patch<Registration>(`${this.url}/${id}`, { status })
      .pipe(tap(() => this.refreshPendingCount()));
  }

  /** Used by check-in: saves the whole participants list of one registration. */
  saveParticipants(id: number, participants: Participant[]): Observable<Registration> {
    return this.http.patch<Registration>(`${this.url}/${id}`, { participants });
  }

  remove(id: number): Observable<void> {
    return this.http
      .delete<void>(`${this.url}/${id}`)
      .pipe(tap(() => this.refreshPendingCount()));
  }
}
