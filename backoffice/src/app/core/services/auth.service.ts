import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { ProfileDto, MyProviderDto } from '../models/auth.model';
import { ClerkService } from './clerk.service';
import { RoleService } from './role.service';
import { environment } from '../../../environments/environment';
import { getErrorCode, getErrorMessage, getErrorStatus } from '../utils/http-error';

/** Why the backoffice session could not be established. */
export type SessionFailure = 'no-access' | 'blocked' | 'conflict' | 'unauthorized' | 'error';

export type SessionOutcome =
  | { ok: true }
  | { ok: false; reason: SessionFailure; message: string };

/**
 * Talks to the Users API v2 (`/api/auth/*`). Auth lives in the Users API, so this uses
 * `usersApiUrl`; `authApiUrl` still exists in the environment files but points at the same
 * host and `/api` base, and is left for the old code to read.
 */
@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private usersUrl = environment.usersApiUrl;
  private authUrl = `${environment.usersApiUrl}/auth`;

  /** Message left for the login screen when the guard had to send the user back there. */
  private pendingNotice: string | null = null;

  constructor(
    private http: HttpClient,
    private clerkService: ClerkService,
    private roleService: RoleService
  ) {}

  /** Link the Clerk user to the local account (idempotent). Call after every sign-in. */
  sync(): Observable<ProfileDto> {
    return this.http.post<ProfileDto>(`${this.authUrl}/sync`, {});
  }

  /** Account profile read from the database. */
  me(): Observable<ProfileDto> {
    return this.http.get<ProfileDto>(`${this.authUrl}/me`);
  }

  /** Caller's own provider profile (provider role). */
  myProvider(): Observable<MyProviderDto> {
    return this.http.get<MyProviderDto>(`${this.usersUrl}/providers/me`);
  }

  /**
   * Full sign-in handshake shared by the login screen and the auth guard:
   * sync -> access check (admin or provider) -> fresh token -> display name -> session.
   * Definitive failures (no access, blocked, link conflict, 401) also sign the user out of
   * Clerk and clear the session; a transient failure (network, 5xx) leaves Clerk signed in.
   */
  async establishSession(): Promise<SessionOutcome> {
    let profile: ProfileDto;
    try {
      profile = await firstValueFrom(this.sync());
    } catch (err) {
      return this.failSync(err);
    }

    const roles = (profile.roles ?? []).map(role => role.toLowerCase());
    if (!roles.includes('admin') && !roles.includes('provider')) {
      return this.fail('no-access', 'No tienes permisos para acceder al panel de administración.');
    }

    // The role claims are written to Clerk metadata during sync: force a fresh token
    // before any call that depends on them (providers/me, every feature screen).
    await this.clerkService.refreshToken();

    let displayName: string | null = null;
    if (roles.includes('admin')) {
      displayName = 'Administrador';
    } else {
      try {
        const provider = await firstValueFrom(this.myProvider());
        displayName = provider.tradeName?.trim() || provider.legalName?.trim() || null;
      } catch {
        // Best effort: the name is cosmetic, the session is valid without it.
      }
    }

    this.roleService.setSessionFromProfile({ ...profile, roles }, displayName ?? profile.email);
    return { ok: true };
  }

  /** Keep a message for the login screen (shown once). */
  setNotice(message: string): void {
    this.pendingNotice = message;
  }

  /** Read and clear the message left for the login screen. */
  consumeNotice(): string | null {
    const message = this.pendingNotice;
    this.pendingNotice = null;
    return message;
  }

  private async failSync(err: unknown): Promise<SessionOutcome> {
    const status = getErrorStatus(err);
    if (status === 403) {
      return this.fail('blocked', 'Tu cuenta está bloqueada. Contacta al administrador.');
    }
    if (status === 409) {
      const code = getErrorCode(err);
      const message = code === 'admin_relink_forbidden'
        ? 'Esta cuenta de administrador no puede vincularse automáticamente con otro usuario. Contacta al administrador.'
        : 'Tu correo ya está vinculado a otra cuenta de acceso y no se pudo sincronizar. Contacta al administrador.';
      return this.fail('conflict', message);
    }
    if (status === 401) {
      return this.fail('unauthorized', 'Tu sesión no es válida. Inicia sesión nuevamente.');
    }
    // Transient (network, 5xx, 502 Clerk): keep Clerk signed in so a reload retries the sync.
    console.error('Auth sync error:', err);
    this.roleService.clearSession();
    return {
      ok: false,
      reason: 'error',
      message: getErrorMessage(err, 'No se pudo sincronizar el usuario. Verifique que el servidor esté activo.')
    };
  }

  private async fail(reason: Exclude<SessionFailure, 'error'>, message: string): Promise<SessionOutcome> {
    this.roleService.clearSession();
    await this.clerkService.signOut();
    return { ok: false, reason, message };
  }
}
