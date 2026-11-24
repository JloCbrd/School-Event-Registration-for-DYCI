import { HttpErrorResponse } from '@angular/common/http';

/** Turns an HTTP failure into a message that tells the user what to do next. */
export function describeHttpError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'We cannot reach the server. Make sure the API is running (npm run api), then try again.';
    }
    if (error.status === 404) {
      return 'That record no longer exists. Refresh the page to see the latest data.';
    }
    if (error.status >= 500) {
      return 'The server ran into a problem. Please try again in a moment.';
    }
  }
  return 'Something went wrong. Please try again.';
}
