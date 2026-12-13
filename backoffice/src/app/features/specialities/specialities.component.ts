import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { SpecialityDto, SubCategoryDto, CategoryDto, SpecialityRequest } from '../../core/models';
import { SpecialityService, SubCategoryService, CategoryService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';

/** Rows requested per keyset page (the API maximum is 100). */
const PAGE_LIMIT = 50;

@Component({
  selector: 'app-specialities',
  templateUrl: './specialities.component.html',
  styleUrls: ['./specialities.component.scss'],
  standalone: false
})
export class SpecialitiesComponent implements OnInit {
  /** Every speciality loaded so far (keyset pages are appended). */
  specialities: SpecialityDto[] = [];
  filteredSpecialities: SpecialityDto[] = [];
  categories: CategoryDto[] = [];
  subcategories: SubCategoryDto[] = [];
  allSubcategories: SubCategoryDto[] = [];
  loading = false;
  loadingMore = false;
  error = '';

  /** Cursor of the next page; null when the last page was loaded. */
  nextCursor: string | number | null = null;

  // Filtros
  searchTerm = '';
  filterCategoryId: number | null = null;
  filterSubCategoryId: number | null = null;
  includeInactive = true;

  // Modal
  showModal = false;
  modalMode: 'create' | 'edit' = 'create';
  modalError = '';
  saving = false;
  selectedSpeciality: SpecialityDto | null = null;

  // Formulario
  formData = { subcategoryId: 0, name: '', slug: '', description: '' };
  modalCategories: CategoryDto[] = [];
  modalSubcategories: SubCategoryDto[] = [];
  modalSelectedCategoryId: number | null = null;
  loadingModalSubcategories = false;

  // Confirmación de archivado
  showArchiveConfirm = false;
  specialityToArchive: SpecialityDto | null = null;

  constructor(
    private specialityService: SpecialityService,
    private subcategoryService: SubCategoryService,
    private categoryService: CategoryService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadCategories();
    this.loadAllSubcategories();
    this.loadSpecialities();
  }

  /** Parents are loaded with inactive rows too, so rows under an archived parent still show its name. */
  loadCategories(): void {
    this.categoryService.getAll(true).subscribe({
      next: (categories) => {
        this.categories = categories;
        this.modalCategories = categories;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error loading categories:', err);
      }
    });
  }

  loadAllSubcategories(): void {
    this.subcategoryService.getAll({ includeInactive: true }).subscribe({
      next: (subcategories) => {
        this.allSubcategories = subcategories;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error loading subcategories:', err);
      }
    });
  }

  /** Loads the first page for the current filters (replaces the loaded rows). */
  loadSpecialities(): void {
    this.loading = true;
    this.error = '';
    this.nextCursor = null;

    this.specialityService.list({
      subcategoryId: this.filterSubCategoryId,
      includeInactive: this.includeInactive,
      limit: PAGE_LIMIT
    }).subscribe({
      next: (page) => {
        this.specialities = page.items;
        this.nextCursor = page.nextCursor;
        this.applyFilter();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar especialidades');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Appends the next keyset page. */
  loadMore(): void {
    if (this.nextCursor === null || this.loadingMore) return;

    this.loadingMore = true;
    this.specialityService.list({
      subcategoryId: this.filterSubCategoryId,
      includeInactive: this.includeInactive,
      after: this.nextCursor,
      limit: PAGE_LIMIT
    }).subscribe({
      next: (page) => {
        this.specialities = [...this.specialities, ...page.items];
        this.nextCursor = page.nextCursor;
        this.applyFilter();
        this.loadingMore = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar más especialidades');
        this.loadingMore = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Search and category filters run over the loaded rows; the subcategory filter is sent to the API. */
  applyFilter(): void {
    let filtered = this.specialities;

    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(sp =>
        sp.name.toLowerCase().includes(term) ||
        sp.slug.toLowerCase().includes(term) ||
        (sp.description ?? '').toLowerCase().includes(term)
      );
    }

    if (this.filterCategoryId && !this.filterSubCategoryId) {
      const subIds = this.allSubcategories
        .filter(sub => sub.categoryId === this.filterCategoryId)
        .map(sub => sub.id);
      filtered = filtered.filter(sp => subIds.includes(sp.subcategoryId));
    }

    this.filteredSpecialities = filtered;
  }

  onSearch(): void {
    this.applyFilter();
  }

  onFilterCategory(): void {
    this.filterSubCategoryId = null;
    this.subcategories = this.filterCategoryId
      ? this.allSubcategories.filter(sub => sub.categoryId === this.filterCategoryId)
      : [];
    this.applyFilter();
  }

  onFilterSubCategory(): void {
    this.loadSpecialities();
  }

  onToggleInactive(): void {
    this.loadSpecialities();
  }

  getSubCategoryName(subCategoryId: number): string {
    const sub = this.allSubcategories.find(s => s.id === subCategoryId);
    return sub ? sub.name : 'Sin subcategoría';
  }

  getCategoryForSubCategory(subCategoryId: number): string {
    const sub = this.allSubcategories.find(s => s.id === subCategoryId);
    if (!sub) return '';
    const cat = this.categories.find(c => c.id === sub.categoryId);
    return cat ? cat.name : '';
  }

  // ======== CRUD Modal ========

  openCreateModal(): void {
    this.modalMode = 'create';
    this.selectedSpeciality = null;
    this.modalSelectedCategoryId = this.filterCategoryId ?? this.categories.find(c => c.isActive)?.id ?? null;
    this.formData = { subcategoryId: this.filterSubCategoryId ?? 0, name: '', slug: '', description: '' };
    this.modalSubcategories = [];
    this.modalError = '';
    if (this.modalSelectedCategoryId) {
      this.loadModalSubcategories(this.modalSelectedCategoryId);
    }
    this.showModal = true;
  }

  openEditModal(speciality: SpecialityDto): void {
    this.modalMode = 'edit';
    this.selectedSpeciality = speciality;

    const sub = this.allSubcategories.find(s => s.id === speciality.subcategoryId);
    this.modalSelectedCategoryId = sub ? sub.categoryId : null;

    this.formData = {
      subcategoryId: speciality.subcategoryId,
      name: speciality.name,
      slug: speciality.slug,
      description: speciality.description ?? ''
    };
    this.modalError = '';

    if (this.modalSelectedCategoryId) {
      this.loadModalSubcategories(this.modalSelectedCategoryId);
    }
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.selectedSpeciality = null;
    this.modalError = '';
  }

  onModalCategoryChange(): void {
    this.formData.subcategoryId = 0;
    this.modalSubcategories = [];
    if (this.modalSelectedCategoryId) {
      this.loadModalSubcategories(this.modalSelectedCategoryId);
    }
  }

  /** Subcategories of the chosen category: active ones, plus the current parent when editing. */
  loadModalSubcategories(categoryId: number): void {
    this.loadingModalSubcategories = true;
    this.subcategoryService.getByCategoryId(categoryId, true).subscribe({
      next: (subcategories) => {
        this.modalSubcategories = subcategories.filter(
          sub => sub.isActive || sub.id === this.selectedSpeciality?.subcategoryId
        );
        this.loadingModalSubcategories = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingModalSubcategories = false;
        this.cdr.detectChanges();
      }
    });
  }

  saveSpeciality(): void {
    const request: SpecialityRequest = {
      subcategoryId: this.formData.subcategoryId,
      name: this.formData.name.trim(),
      description: this.formData.description.trim()
    };
    // Without a slug the API derives it from the name (create) or keeps the current one (update).
    const slug = this.formData.slug.trim();
    if (slug) request.slug = slug;

    this.saving = true;
    this.modalError = '';

    if (this.modalMode === 'create') {
      this.specialityService.create(request).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(err, 'Error al crear especialidad')
      });
    } else if (this.selectedSpeciality) {
      this.specialityService.update(this.selectedSpeciality.id, request).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(err, 'Error al actualizar especialidad')
      });
    }
  }

  private onSaved(): void {
    this.saving = false;
    this.closeModal();
    this.loadSpecialities();
  }

  private onSaveError(err: unknown, fallback: string): void {
    this.saving = false;
    this.modalError = getErrorMessage(err, fallback);
    this.cdr.detectChanges();
  }

  // ======== Status / archive ========

  /** Activate or deactivate through PATCH /api/specialities/{id}/status. */
  toggleStatus(speciality: SpecialityDto): void {
    this.error = '';
    this.specialityService.setStatus(speciality.id, !speciality.isActive).subscribe({
      next: () => this.loadSpecialities(),
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cambiar el estado de la especialidad');
        this.cdr.detectChanges();
      }
    });
  }

  confirmArchive(speciality: SpecialityDto): void {
    this.specialityToArchive = speciality;
    this.showArchiveConfirm = true;
  }

  cancelArchive(): void {
    this.specialityToArchive = null;
    this.showArchiveConfirm = false;
  }

  /** DELETE archives the speciality (isActive = false); it is never removed. */
  archiveSpeciality(): void {
    if (!this.specialityToArchive) return;

    this.specialityService.archive(this.specialityToArchive.id).subscribe({
      next: () => {
        this.cancelArchive();
        this.loadSpecialities();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al archivar especialidad');
        this.cancelArchive();
        this.cdr.detectChanges();
      }
    });
  }
}
