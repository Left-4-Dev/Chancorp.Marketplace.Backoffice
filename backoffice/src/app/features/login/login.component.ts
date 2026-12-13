import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ClerkService } from '../../core/services/clerk.service';
import { AuthService } from '../../core/services/auth.service';
import { RoleService } from '../../core/services/role.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
  standalone: false
})
export class LoginComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('signInContainer') signInContainer!: ElementRef<HTMLDivElement>;

  loading = true;
  syncing = false;
  error = '';

  private signedInSub!: Subscription;

  constructor(
    private clerkService: ClerkService,
    private authService: AuthService,
    private roleService: RoleService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.initClerk();
  }

  ngAfterViewInit(): void {
    // Se monta el sign-in después de que Clerk cargue y la vista esté lista
  }

  ngOnDestroy(): void {
    this.signedInSub?.unsubscribe();
    if (this.signInContainer?.nativeElement) {
      this.clerkService.unmountSignIn(this.signInContainer.nativeElement);
    }
  }

  private async initClerk(): Promise<void> {
    try {
      await this.clerkService.init();
      this.loading = false;
      this.cdr.detectChanges();

      // Message left by the auth guard when it sent the user back here (blocked, no access...)
      this.error = this.authService.consumeNotice() ?? '';

      if (!this.clerkService.isSignedIn) {
        this.mountSignIn();
      }

      // Already signed in: emits right away and syncs; otherwise fires once the user signs in.
      this.signedInSub = this.clerkService.isSignedIn$.subscribe(signedIn => {
        if (signedIn && !this.syncing) {
          this.syncAndRedirect();
        }
      });
    } catch (err) {
      this.loading = false;
      this.error = 'Error al inicializar la autenticación. Intente recargar la página.';
      console.error('Clerk init error:', err);
    }
  }

  private mountSignIn(): void {
    // Montar el formulario de sign-in de Clerk (tras renderizar el contenedor)
    setTimeout(() => {
      if (this.signInContainer?.nativeElement) {
        this.clerkService.mountSignIn(this.signInContainer.nativeElement);
      }
    });
  }

  private async syncAndRedirect(): Promise<void> {
    this.syncing = true;
    this.error = '';
    this.cdr.detectChanges();

    const outcome = await this.authService.establishSession();

    if (!outcome.ok) {
      this.error = outcome.message;
      this.syncing = false;
      this.cdr.detectChanges();
      // Definitive failures signed the user out: offer the sign-in form again.
      if (!this.clerkService.isSignedIn) {
        this.mountSignIn();
      }
      return;
    }

    // Admins land on their dashboard, providers on their products.
    this.router.navigate([this.roleService.isAdmin ? '/dashboard' : '/provider/products']);
    this.syncing = false;
  }
}
