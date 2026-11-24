import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_URL } from '../api.config';
import { CampusEvent, EventDraft } from '../models/event.model';

/** All HTTP calls for events. Components subscribe to the returned Observables. */
@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/events`;

  getAll(): Observable<CampusEvent[]> {
    return this.http.get<CampusEvent[]>(this.url);
  }

  create(draft: EventDraft): Observable<CampusEvent> {
    return this.http.post<CampusEvent>(this.url, draft);
  }

  update(id: number, draft: EventDraft): Observable<CampusEvent> {
    return this.http.put<CampusEvent>(`${this.url}/${id}`, draft);
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
