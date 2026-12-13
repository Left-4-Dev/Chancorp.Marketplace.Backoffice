import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LayoutComponent } from './layout/layout.component';
import { AuthGuard } from './core/guards/auth.guard';
import { RoleGuard } from './core/guards/role.guard';

const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./features/login/login.module').then(m => m.LoginModule)
  },
  {
    path: '',
    component: LayoutComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { 
        path: 'dashboard', 
        canActivate: [RoleGuard],
        data: { role: 'admin' },
        loadChildren: () => import('./features/dashboard/dashboard.module').then(m => m.DashboardModule) 
      },
      { 
        path: 'categories', 
        loadChildren: () => import('./features/categories/categories.module').then(m => m.CategoriesModule) 
      },
      { 
        path: 'subcategories', 
        loadChildren: () => import('./features/subcategories/subcategories.module').then(m => m.SubcategoriesModule) 
      },
      { 
        path: 'specialities', 
        loadChildren: () => import('./features/specialities/specialities.module').then(m => m.SpecialitiesModule) 
      },
      { 
        path: 'products', 
        loadChildren: () => import('./features/products/products.module').then(m => m.ProductsModule) 
      },
      { 
        path: 'providers', 
        loadChildren: () => import('./features/providers/providers.module').then(m => m.ProvidersModule) 
      },
      { 
        path: 'orders', 
        loadChildren: () => import('./features/orders/orders.module').then(m => m.OrdersModule) 
      },
      // Admin lists of every provider's quotes (read-only detail at quotes/:id) and installments.
      { 
        path: 'quotes', 
        loadChildren: () => import('./features/admin-quotes/admin-quotes.module').then(m => m.AdminQuotesModule) 
      },
      { 
        path: 'installments', 
        loadChildren: () => import('./features/admin-installments/admin-installments.module').then(m => m.AdminInstallmentsModule) 
      },
      // One moderation screen: the pending queue (status filter starts at `pending`) and the list of every status.
      { 
        path: 'pending-reviews', 
        data: { initialStatus: 'pending' },
        loadChildren: () => import('./features/reviews/reviews.module').then(m => m.ReviewsModule) 
      },
      { 
        path: 'reviews', 
        loadChildren: () => import('./features/reviews/reviews.module').then(m => m.ReviewsModule) 
      },
      // Own notifications of the signed-in user (admin and provider); opened from the header bell.
      { 
        path: 'notifications', 
        loadChildren: () => import('./features/notifications/notifications.module').then(m => m.NotificationsModule) 
      },
      // Rutas de proveedor (cada módulo de feature aplica RoleGuard con su rol)
      { 
        path: 'provider/products', 
        loadChildren: () => import('./features/provider-products/provider-products.module').then(m => m.ProviderProductsModule) 
      },
      // Manual order creation was removed in v2 (quotes replace it); old links land on the provider's order list.
      { path: 'provider/orders', redirectTo: 'provider/search-orders', pathMatch: 'full' },
      { 
        path: 'provider/search-orders', 
        loadChildren: () => import('./features/provider-search-orders/provider-search-orders.module').then(m => m.ProviderSearchOrdersModule) 
      },
      { 
        path: 'provider/credit-offers', 
        loadChildren: () => import('./features/provider-credit-offers/provider-credit-offers.module').then(m => m.ProviderCreditOffersModule) 
      },
      { 
        path: 'provider/installments', 
        loadChildren: () => import('./features/provider-installments/provider-installments.module').then(m => m.ProviderInstallmentsModule) 
      },
      { 
        path: 'provider/quotes', 
        loadChildren: () => import('./features/provider-quotes/provider-quotes.module').then(m => m.ProviderQuotesModule) 
      },
      // Providers can no longer moderate (they report reviews); old links land on the review list.
      { path: 'provider/pending-reviews', redirectTo: 'provider/reviews', pathMatch: 'full' },
      { 
        path: 'provider/reviews', 
        loadChildren: () => import('./features/provider-reviews/provider-reviews.module').then(m => m.ProviderReviewsModule) 
      },
      { 
        path: 'provider/settings/profile', 
        loadChildren: () => import('./features/provider-profile/provider-profile.module').then(m => m.ProviderProfileModule) 
      },
      { 
        path: 'provider/dashboard', 
        canActivate: [RoleGuard],
        data: { role: 'provider' },
        loadChildren: () => import('./features/dashboard/dashboard.module').then(m => m.DashboardModule), 
        pathMatch: 'full' 
      }
    ]
  },
  { path: '**', redirectTo: 'login' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
