import { Routes } from '@angular/router';

import { roleGuard, signedOutGuard } from './core/guards/role.guard';

/**
 * Every page is lazy-loaded, so its code is only downloaded when the user opens it.
 * roleGuard decides who may open a page: organizers, students, or both.
 */
export const routes: Routes = [
  // Public landing page. Signed-in users skip it and go straight to their home page.
  {
    path: '',
    pathMatch: 'full',
    title: 'CampusPass | School Event Registration',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./features/landing/landing.component').then((m) => m.LandingComponent),
  },
  {
    path: 'sign-in',
    title: 'Sign in | CampusPass',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./features/sign-in/sign-in.component').then((m) => m.SignInComponent),
  },

  // ---------- organizers ----------
  {
    path: 'dashboard',
    title: 'Dashboard | CampusPass',
    canActivate: [roleGuard('organizer')],
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'registrations',
    title: 'Registrations | CampusPass',
    canActivate: [roleGuard('organizer')],
    loadComponent: () =>
      import('./features/registrations/registrations.component').then((m) => m.RegistrationsComponent),
  },
  {
    path: 'registrations/:id/edit',
    title: 'Edit registration | CampusPass',
    canActivate: [roleGuard('organizer')],
    loadComponent: () =>
      import('./features/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'check-in',
    title: 'Check-in | CampusPass',
    canActivate: [roleGuard('organizer')],
    loadComponent: () =>
      import('./features/check-in/check-in.component').then((m) => m.CheckInComponent),
  },
  {
    path: 'lab',
    title: 'FormArray lab | CampusPass',
    canActivate: [roleGuard('organizer')],
    loadComponent: () => import('./features/lab/lab.component').then((m) => m.LabComponent),
  },

  // ---------- students ----------
  {
    path: 'my-tickets',
    title: 'My tickets | CampusPass',
    canActivate: [roleGuard('student')],
    loadComponent: () =>
      import('./features/my-tickets/my-tickets.component').then((m) => m.MyTicketsComponent),
  },

  // ---------- both ----------
  {
    path: 'events',
    title: 'Events | CampusPass',
    canActivate: [roleGuard('organizer', 'student')],
    loadComponent: () => import('./features/events/events.component').then((m) => m.EventsComponent),
  },
  {
    path: 'register',
    title: 'Register participants | CampusPass',
    canActivate: [roleGuard('organizer', 'student')],
    loadComponent: () =>
      import('./features/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: '**',
    title: 'Page not found | CampusPass',
    loadComponent: () =>
      import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
];
