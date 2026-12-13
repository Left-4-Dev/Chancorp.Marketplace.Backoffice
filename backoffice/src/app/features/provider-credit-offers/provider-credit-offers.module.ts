import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderCreditOffersComponent } from './provider-credit-offers.component';
import { ProviderCreditOffersSharedModule } from './provider-credit-offers-shared.module';

const routes: Routes = [
  { path: '', component: ProviderCreditOffersComponent, canActivate: [RoleGuard], data: { role: 'provider' } }
];

@NgModule({
  imports: [ProviderCreditOffersSharedModule, RouterModule.forChild(routes)]
})
export class ProviderCreditOffersModule { }
