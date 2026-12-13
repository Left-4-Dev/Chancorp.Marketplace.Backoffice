import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderQuotesComponent } from '../provider-quotes/provider-quotes.component';
import { ProviderQuotesSharedModule } from '../provider-quotes/provider-quotes-shared.module';
import { QuoteDetailComponent } from '../provider-quotes/quote-detail/quote-detail.component';

/**
 * Admin quotes of every provider: the provider list and detail screens in admin mode (`data.scope`), where the detail
 * is read-only (no proposal form, no decline).
 */
const routes: Routes = [
  { path: '', component: ProviderQuotesComponent, canActivate: [RoleGuard], data: { role: 'admin', scope: 'admin' } },
  { path: ':id', component: QuoteDetailComponent, canActivate: [RoleGuard], data: { role: 'admin', scope: 'admin' } }
];

@NgModule({
  imports: [
    ProviderQuotesSharedModule,
    RouterModule.forChild(routes)
  ]
})
export class AdminQuotesModule { }
