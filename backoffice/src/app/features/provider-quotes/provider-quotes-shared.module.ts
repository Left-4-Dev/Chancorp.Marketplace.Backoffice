import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProviderQuotesComponent } from './provider-quotes.component';
import { QuoteDetailComponent } from './quote-detail/quote-detail.component';
import { QuoteProposalFormComponent } from './quote-proposal-form/quote-proposal-form.component';

/**
 * Declares and exports the quote list and detail screens without any route, so the admin quotes feature can reuse
 * them in read-only mode. {@link ProviderQuotesModule} adds the provider routes (and their guard) on top of it.
 */
@NgModule({
  declarations: [
    ProviderQuotesComponent,
    QuoteDetailComponent,
    QuoteProposalFormComponent
  ],
  imports: [CommonModule, FormsModule, RouterModule],
  exports: [ProviderQuotesComponent, QuoteDetailComponent]
})
export class ProviderQuotesSharedModule { }
