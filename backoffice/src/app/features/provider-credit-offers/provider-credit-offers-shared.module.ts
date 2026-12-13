import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { ProviderCreditOffersComponent } from './provider-credit-offers.component';

/**
 * Declares and exports the credit offers screen without any route, so another feature (the admin providers
 * feature) can embed it. {@link ProviderCreditOffersModule} adds the provider route on top of it.
 */
@NgModule({
  declarations: [ProviderCreditOffersComponent],
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  exports: [ProviderCreditOffersComponent]
})
export class ProviderCreditOffersSharedModule { }
