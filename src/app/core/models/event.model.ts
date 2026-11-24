export const EVENT_CATEGORIES = ['Academic', 'Sports', 'Arts', 'Tech', 'Community'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** A school event that people can register for. (Named CampusEvent to avoid the browser's Event type.) */
export interface CampusEvent {
  id: number;
  title: string;
  category: EventCategory;
  /** Date in YYYY-MM-DD format. */
  date: string;
  /** Start time in HH:mm (24-hour) format. */
  time: string;
  venue: string;
  capacity: number;
  description: string;
}

/** The fields the user fills in; the API assigns the id. */
export type EventDraft = Omit<CampusEvent, 'id'>;
