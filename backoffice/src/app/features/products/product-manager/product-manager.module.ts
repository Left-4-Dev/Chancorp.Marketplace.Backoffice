import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductManagerComponent } from './product-manager.component';
import { ProductEditorComponent } from './product-editor.component';

/** Product list and editor shared by the admin (`/products`) and provider (`/provider/products`) screens. */
@NgModule({
  declarations: [ProductManagerComponent, ProductEditorComponent],
  imports: [CommonModule, FormsModule],
  exports: [ProductManagerComponent]
})
export class ProductManagerModule { }
