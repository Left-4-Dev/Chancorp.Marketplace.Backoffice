import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProviderProductsComponent } from './provider-products.component';
import { ProductManagerModule } from '../products/product-manager/product-manager.module';

const routes: Routes = [
  { path: '', component: ProviderProductsComponent, canActivate: [RoleGuard], data: { role: 'provider' } }
];

@NgModule({
  declarations: [
    ProviderProductsComponent
  ],
  imports: [
    CommonModule,
    ProductManagerModule,
    RouterModule.forChild(routes)
  ]
})
export class ProviderProductsModule { }
