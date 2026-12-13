import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderInstallmentsComponent } from '../provider-installments/provider-installments.component';
import { ProviderInstallmentsSharedModule } from '../provider-installments/provider-installments-shared.module';

/** Admin installments of every provider: the provider installments screen in admin mode (`data.scope`). */
const routes: Routes = [
  { path: '', component: ProviderInstallmentsComponent, canActivate: [RoleGuard], data: { role: 'admin', scope: 'admin' } }
];

@NgModule({
  imports: [
    ProviderInstallmentsSharedModule,
    RouterModule.forChild(routes)
  ]
})
export class AdminInstallmentsModule { }
