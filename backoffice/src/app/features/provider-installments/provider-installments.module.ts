import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { OrderDetailModule } from '../orders/order-detail/order-detail.module';
import { ProviderInstallmentsComponent } from './provider-installments.component';

const routes: Routes = [
  { path: '', component: ProviderInstallmentsComponent, canActivate: [RoleGuard], data: { role: 'provider' } }
];

@NgModule({
  declarations: [
    ProviderInstallmentsComponent
  ],
  imports: [
    CommonModule,
    OrderDetailModule,
    RouterModule.forChild(routes)
  ]
})
export class ProviderInstallmentsModule { }
