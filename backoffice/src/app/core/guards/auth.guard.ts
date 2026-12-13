import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { ClerkService } from '../services/clerk.service';
import { AuthService } from '../services/auth.service';
import { RoleService } from '../services/role.service';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  constructor(
    private clerkService: ClerkService,
    private authService: AuthService,
    private roleService: RoleService,
    private router: Router
  ) {}

  async canActivate(): Promise<boolean> {
    // Esperar a que Clerk cargue si aún no lo ha hecho
    if (!this.clerkService.isLoaded) {
      await this.clerkService.init();
    }

    if (!this.clerkService.isSignedIn) {
      this.router.navigate(['/login']);
      return false;
    }

    // Clerk is signed in but there is no confirmed session yet: run the sync handshake.
    if (!this.roleService.session) {
      const outcome = await this.authService.establishSession();
      if (!outcome.ok) {
        // Definitive failures already signed the user out; a transient one must not leave
        // an unverified Clerk session behind, so sign out here as well (as before).
        this.authService.setNotice(outcome.message);
        await this.clerkService.signOut();
        this.router.navigate(['/login']);
        return false;
      }
    }

    return true;
  }
}
