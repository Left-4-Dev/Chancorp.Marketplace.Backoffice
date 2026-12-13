import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, filter } from 'rxjs';
import { ProfileDto } from '../models/auth.model';

export type UserRole = 'admin' | 'provider';

export interface UserSession {
  /**
   * Primary backoffice role: `admin` when the account is an admin, else `provider`.
   * Kept for the screens that still read a single role; use `roles` for new code.
   */
  role: UserRole;
  /** Every role the account holds, lowercase (`admin`, `provider`, `client`). */
  roles: string[];
  userId: number | null;
  providerId: number | null;
  displayName: string;
  email: string;
}

@Injectable({
  providedIn: 'root'
})
export class RoleService {
  // No role until the backend sync confirms Admin or Provider (null = unauthenticated).
  private currentSession$ = new BehaviorSubject<UserSession | null>(null);

  // Emits only confirmed sessions, so subscribers never see a role that was not verified.
  session$ = this.currentSession$.pipe(
    filter((session): session is UserSession => session !== null)
  );

  constructor(private router: Router) {}

  get session(): UserSession | null {
    return this.currentSession$.value;
  }

  get role(): UserRole | null {
    return this.session?.role ?? null;
  }

  get roles(): string[] {
    return this.session?.roles ?? [];
  }

  get isAdmin(): boolean {
    return this.hasRole('admin');
  }

  get isProvider(): boolean {
    return this.hasRole('provider');
  }

  get providerId(): number {
    return this.session?.providerId ?? 0;
  }

  get userId(): number {
    return this.session?.userId ?? 0;
  }

  hasRole(role: string): boolean {
    return this.roles.includes(role.toLowerCase());
  }

  /**
   * Establish the session from the `ProfileDto` returned by POST /api/auth/sync.
   * Only admin and provider accounts get a session; anything else is ignored.
   */
  setSessionFromProfile(profile: ProfileDto, displayName: string): void {
    const roles = (profile.roles ?? []).map(role => role.toLowerCase());
    const isAdmin = roles.includes('admin');
    if (!isAdmin && !roles.includes('provider')) return;

    this.currentSession$.next({
      role: isAdmin ? 'admin' : 'provider',
      roles,
      userId: profile.userId ?? null,
      providerId: isAdmin ? null : profile.providerId ?? null,
      displayName,
      email: profile.email
    });
  }

  /** Limpiar sesión al hacer logout */
  clearSession(): void {
    this.currentSession$.next(null);
  }

  updateDisplayName(name: string): void {
    const session = this.session;
    if (!session) return;
    this.currentSession$.next({ ...session, displayName: name });
  }
}
