import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderQuotesComponent } from './provider-quotes.component';
import { ProviderQuotesSharedModule } from './provider-quotes-shared.module';
import { QuoteDetailComponent } from './quote-detail/quote-detail.component';

const routes: Routes = [
  { path: '', component: ProviderQuotesComponent, canActivate: [RoleGuard], data: { role: 'provider' } },
  { path: ':id', component: QuoteDetailComponent, canActivate: [RoleGuard], data: { role: 'provider' } }
];

@NgModule({
  imports: [
    ProviderQuotesSharedModule,
    RouterModule.forChild(routes)
  ]
})
export class ProviderQuotesModule { }
