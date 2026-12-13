import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderQuotesComponent } from './provider-quotes.component';
import { QuoteDetailComponent } from './quote-detail/quote-detail.component';
import { QuoteProposalFormComponent } from './quote-proposal-form/quote-proposal-form.component';

const routes: Routes = [
  { path: '', component: ProviderQuotesComponent, canActivate: [RoleGuard], data: { role: 'provider' } },
  { path: ':id', component: QuoteDetailComponent, canActivate: [RoleGuard], data: { role: 'provider' } }
];

@NgModule({
  declarations: [
    ProviderQuotesComponent,
    QuoteDetailComponent,
    QuoteProposalFormComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule.forChild(routes)
  ]
})
export class ProviderQuotesModule { }
