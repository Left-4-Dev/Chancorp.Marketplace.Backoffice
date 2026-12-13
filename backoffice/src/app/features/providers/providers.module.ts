import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProvidersComponent } from './providers.component';
import { ProviderCreditOffersSharedModule } from '../provider-credit-offers/provider-credit-offers-shared.module';

const routes: Routes = [
  { path: '', component: ProvidersComponent, canActivate: [RoleGuard], data: { role: 'admin' } }
];

@NgModule({
  declarations: [
    ProvidersComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    ProviderCreditOffersSharedModule,
    RouterModule.forChild(routes)
  ]
})
export class ProvidersModule { }
