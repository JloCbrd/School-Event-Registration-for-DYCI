import { CampusEvent } from '../models/event.model';
import { Registration } from '../models/registration.model';

export type CapacityLevel = 'open' | 'almost' | 'full';

const MS_PER_DAY = 86_400_000;

/** Participants holding a slot for an event (cancelled registrations free their slots). */
export function slotsTaken(eventId: number, registrations: readonly Registration[]): number {
  return registrations
    .filter((r) => r.eventId === eventId && r.status !== 'Cancelled')
    .reduce((total, r) => total + r.participants.length, 0);
}

/** Total participants across registrations, ignoring cancelled ones. */
export function countParticipants(registrations: readonly Registration[]): number {
  return registrations
    .filter((r) => r.status !== 'Cancelled')
    .reduce((total, r) => total + r.participants.length, 0);
}

export function checkedInCount(registration: Registration): number {
  return registration.participants.filter((p) => p.checkedInAt !== null).length;
}

export function eventStart(event: CampusEvent): Date {
  return new Date(`${event.date}T${event.time}:00`);
}

export function isPast(event: CampusEvent, now: Date = new Date()): boolean {
  return eventStart(event).getTime() < now.getTime();
}

export function sortByStart(events: readonly CampusEvent[]): CampusEvent[] {
  return [...events].sort((a, b) => eventStart(a).getTime() - eventStart(b).getTime());
}

/** Whole calendar days from today until the event (0 = today, negative = already passed). */
export function daysUntil(event: CampusEvent, now: Date = new Date()): number {
  const eventDay = new Date(`${event.date}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((eventDay.getTime() - today.getTime()) / MS_PER_DAY);
}

export function startsLabel(event: CampusEvent, now: Date = new Date()): string {
  if (isPast(event, now)) {
    return 'Ended';
  }
  const days = daysUntil(event, now);
  if (days === 0) {
    return 'Today';
  }
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function capacityLevel(taken: number, capacity: number): CapacityLevel {
  if (taken >= capacity) {
    return 'full';
  }
  return taken / capacity >= 0.8 ? 'almost' : 'open';
}

/** Today's date as YYYY-MM-DD in the local time zone. */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
