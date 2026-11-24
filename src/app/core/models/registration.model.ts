export type RegistrationType = 'individual' | 'group';

export const REGISTRATION_STATUSES = ['Pending', 'Confirmed', 'Cancelled'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const YEAR_LEVELS = [
  'Grade 11',
  'Grade 12',
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'Faculty / Staff',
] as const;

/** One person on a registration. Each participant gets their own pass code. */
export interface Participant {
  passCode: string;
  fullName: string;
  email: string;
  yearLevel: string;
  course: string;
  /** ISO timestamp, or null while the participant has not checked in. */
  checkedInAt: string | null;
}

/** One registration = one group signing up for one event. */
export interface Registration {
  id: number;
  eventId: number;
  groupName: string;
  type?: RegistrationType;
  status: RegistrationStatus;
  createdAt: string;
  /** Email of the student who submitted it. Empty when an organizer encoded it. */
  createdBy?: string;
  participants: Participant[];
}

/** What the register form collects for each participant. */
export type ParticipantInput = Pick<Participant, 'fullName' | 'email' | 'yearLevel' | 'course'>;

export interface RegistrationDraft {
  eventId: number;
  groupName: string;
  type: RegistrationType;
  createdBy: string;
  participants: ParticipantInput[];
}

/** A participant row while editing: rows that were already saved keep their pass code. */
export type ParticipantEdit = ParticipantInput & { passCode: string | null };

/** What the edit form sends back. The event and status do not change while editing. */
export interface RegistrationEdit {
  groupName: string;
  type: RegistrationType;
  participants: ParticipantEdit[];
}
