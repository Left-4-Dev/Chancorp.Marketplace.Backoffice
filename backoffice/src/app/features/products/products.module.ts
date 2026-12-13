import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role.guard';
import { ProductsComponent } from './products.component';
import { ProductManagerModule } from './product-manager/product-manager.module';

const routes: Routes = [
  { path: '', component: ProductsComponent, canActivate: [RoleGuard], data: { role: 'admin' } }
];

@NgModule({
  declarations: [
    ProductsComponent
  ],
  imports: [
    CommonModule,
    ProductManagerModule,
    RouterModule.forChild(routes)
  ]
})
export class ProductsModule { }
