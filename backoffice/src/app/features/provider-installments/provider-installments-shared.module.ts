import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrderDetailModule } from '../orders/order-detail/order-detail.module';
import { ProviderInstallmentsComponent } from './provider-installments.component';

/**
 * Declares and exports the installments screen without any route, so the admin installments feature can reuse it
 * in admin mode. {@link ProviderInstallmentsModule} adds the provider route (and its guard) on top of it.
 */
@NgModule({
  declarations: [ProviderInstallmentsComponent],
  imports: [CommonModule, FormsModule, OrderDetailModule],
  exports: [ProviderInstallmentsComponent]
})
export class ProviderInstallmentsSharedModule { }
