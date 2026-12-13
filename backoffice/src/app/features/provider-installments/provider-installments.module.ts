import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderInstallmentsComponent } from './provider-installments.component';
import { ProviderInstallmentsSharedModule } from './provider-installments-shared.module';

const routes: Routes = [
  { path: '', component: ProviderInstallmentsComponent, canActivate: [RoleGuard], data: { role: 'provider' } }
];

@NgModule({
  imports: [
    ProviderInstallmentsSharedModule,
    RouterModule.forChild(routes)
  ]
})
export class ProviderInstallmentsModule { }
