import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrderDetailComponent } from './order-detail.component';
import { InstallmentPanelComponent } from './installment-panel/installment-panel.component';

/** Order detail modal, imported by the admin and provider order lists. It has no routes. */
@NgModule({
  declarations: [OrderDetailComponent, InstallmentPanelComponent],
  imports: [CommonModule, FormsModule],
  exports: [OrderDetailComponent]
})
export class OrderDetailModule { }
