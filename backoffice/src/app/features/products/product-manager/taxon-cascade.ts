import { Observable, map, of, switchMap } from 'rxjs';
import { TaxonRefDto } from '../../../core/models';
import {
  CategoryService,
  ProviderCategoryService,
  SpecialityService,
  SubCategoryService
} from '../../../core/services';
import { getErrorMessage } from '../../../core/utils/http-error';

export interface TaxonOption {
  id: number;
  name: string;
}

/**
 * Category, subcategory and speciality selects that load each other (Products API v2 taxonomy).
 * The categories offered are the provider's own; when it has none (or no provider is chosen) every active category.
 * `changed` runs after every async update so the host component can refresh its view (the app is zoneless).
 */
export class TaxonCascade {
  categories: TaxonOption[] = [];
  subcategories: TaxonOption[] = [];
  specialities: TaxonOption[] = [];

  categoryId: number | null = null;
  subcategoryId: number | null = null;
  specialityId: number | null = null;

  loadingCategories = false;
  loadingSubcategories = false;
  loadingSpecialities = false;
  error = '';

  /** Bumped by every reset so answers of an older selection are dropped. */
  private generation = 0;

  constructor(
    private categoryService: CategoryService,
    private providerCategoryService: ProviderCategoryService,
    private subcategoryService: SubCategoryService,
    private specialityService: SpecialityService,
    private changed: () => void
  ) {}

  /** Clears the selection and the loaded subcategories and specialities (the categories stay). */
  reset(): void {
    this.generation++;
    this.categoryId = this.subcategoryId = this.specialityId = null;
    this.subcategories = [];
    this.specialities = [];
    this.error = '';
  }

  /** Loads the categories to choose from; `keep` stays listed even when archived or outside the provider's set. */
  loadCategories(providerId: number | null, keep?: TaxonRefDto | null): void {
    const gen = this.generation;
    this.loadingCategories = true;
    this.categories = [];

    const own$: Observable<TaxonOption[]> = providerId
      ? this.providerCategoryService
          .getCategoriesByProvider(providerId)
          .pipe(map(list => list.map(c => ({ id: c.categoryId, name: c.name }))))
      : of([]);

    own$
      .pipe(
        switchMap(own =>
          own.length > 0
            ? of(own)
            : this.categoryService.getAll().pipe(map(list => list.map(c => ({ id: c.id, name: c.name }))))
        )
      )
      .subscribe({
        next: categories => {
          if (gen !== this.generation) return;
          this.categories = this.withKept(categories, keep);
          this.loadingCategories = false;
          this.changed();
        },
        error: err => {
          if (gen !== this.generation) return;
          this.error = getErrorMessage(err, 'No se pudieron cargar las categorías');
          this.loadingCategories = false;
          this.changed();
        }
      });
  }

  onCategoryChange(): void {
    this.subcategoryId = this.specialityId = null;
    this.subcategories = [];
    this.specialities = [];
    if (this.categoryId) this.loadSubcategories(this.categoryId);
  }

  onSubcategoryChange(): void {
    this.specialityId = null;
    this.specialities = [];
    if (this.subcategoryId) this.loadSpecialities(this.subcategoryId);
  }

  /** Edit mode: selects the chain of an existing product, keeping its (possibly archived) values selectable. */
  preselect(
    providerId: number | null,
    category: TaxonRefDto | null,
    subcategory: TaxonRefDto | null,
    speciality: TaxonRefDto | null
  ): void {
    this.reset();
    this.categoryId = category?.id ?? null;
    this.subcategoryId = subcategory?.id ?? null;
    this.specialityId = speciality?.id ?? null;
    this.loadCategories(providerId, category);
    if (category) this.loadSubcategories(category.id, subcategory);
    if (subcategory) this.loadSpecialities(subcategory.id, speciality);
  }

  private loadSubcategories(categoryId: number, keep?: TaxonRefDto | null): void {
    const gen = this.generation;
    this.loadingSubcategories = true;
    this.subcategoryService.getByCategoryId(categoryId).subscribe({
      next: list => {
        if (gen !== this.generation) return;
        this.subcategories = this.withKept(list.map(s => ({ id: s.id, name: s.name })), keep);
        this.loadingSubcategories = false;
        this.changed();
      },
      error: err => {
        if (gen !== this.generation) return;
        this.error = getErrorMessage(err, 'No se pudieron cargar las subcategorías');
        this.loadingSubcategories = false;
        this.changed();
      }
    });
  }

  private loadSpecialities(subcategoryId: number, keep?: TaxonRefDto | null): void {
    const gen = this.generation;
    this.loadingSpecialities = true;
    this.specialityService.getBySubCategoryId(subcategoryId).subscribe({
      next: list => {
        if (gen !== this.generation) return;
        this.specialities = this.withKept(list.map(s => ({ id: s.id, name: s.name })), keep);
        this.loadingSpecialities = false;
        this.changed();
      },
      error: err => {
        if (gen !== this.generation) return;
        this.error = getErrorMessage(err, 'No se pudieron cargar las especialidades');
        this.loadingSpecialities = false;
        this.changed();
      }
    });
  }

  private withKept(options: TaxonOption[], keep?: TaxonRefDto | null): TaxonOption[] {
    return keep && !options.some(o => o.id === keep.id) ? [...options, { id: keep.id, name: keep.name }] : options;
  }
}
