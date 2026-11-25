import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService, Role } from '@core/services/auth.service';
import { IconComponent } from '@shared/components/icon/icon.component';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Choose a role. Students enter their name and email, which is how the app finds
 * their tickets. This is a demo sign-in only: there is no password check.
 */
@Component({
  selector: 'app-sign-in',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './sign-in.component.html',
  styleUrl: './sign-in.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly role = signal<Role>('student');

  protected readonly studentForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(60)],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(EMAIL_PATTERN)],
    }),
  });

  protected signInAsStudent(): void {
    this.studentForm.markAllAsTouched();
    if (this.studentForm.invalid) {
      return;
    }
    const { name, email } = this.studentForm.getRawValue();
    this.auth.signIn({ role: 'student', name, email });
    this.router.navigateByUrl(this.auth.homePath());
  }

  protected signInAsOrganizer(): void {
    this.auth.signIn({ role: 'organizer', name: 'Organizer', email: '' });
    this.router.navigateByUrl(this.auth.homePath());
  }

  protected showError(control: FormControl<string>): boolean {
    return control.invalid && control.touched;
  }
}
