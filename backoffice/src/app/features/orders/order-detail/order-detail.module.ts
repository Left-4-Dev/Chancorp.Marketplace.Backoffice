import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrderDetailComponent } from './order-detail.component';

/** Order detail modal, imported by the admin and provider order lists. It has no routes. */
@NgModule({
  declarations: [OrderDetailComponent],
  imports: [CommonModule, FormsModule],
  exports: [OrderDetailComponent]
})
export class OrderDetailModule { }
