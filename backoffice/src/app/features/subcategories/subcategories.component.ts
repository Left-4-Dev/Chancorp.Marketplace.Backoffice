import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { SubCategoryDto, CategoryDto, SubCategoryRequest } from '../../core/models';
import { SubCategoryService, CategoryService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';

@Component({
  selector: 'app-subcategories',
  templateUrl: './subcategories.component.html',
  styleUrls: ['./subcategories.component.scss'],
  standalone: false
})
export class SubcategoriesComponent implements OnInit {
  subcategories: SubCategoryDto[] = [];
  filteredSubcategories: SubCategoryDto[] = [];
  categories: CategoryDto[] = [];
  loading = false;
  error = '';

  // Paginación (la API devuelve la lista completa; se pagina en el cliente)
  currentPage = 1;
  pageSize = 10;
  totalPages = 1;

  // Filtros
  searchTerm = '';
  filterCategoryId: number | null = null;
  includeInactive = true;

  // Modal
  showModal = false;
  modalMode: 'create' | 'edit' = 'create';
  modalError = '';
  saving = false;
  selectedSubcategory: SubCategoryDto | null = null;

  // Formulario
  formData = { categoryId: 0, name: '', slug: '', description: '' };

  // Confirmación de archivado
  showArchiveConfirm = false;
  subcategoryToArchive: SubCategoryDto | null = null;

  constructor(
    private subcategoryService: SubCategoryService,
    private categoryService: CategoryService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadCategories();
    this.loadSubcategories();
  }

  /** Parents are loaded with inactive rows too, so rows under an archived category still show their parent name. */
  loadCategories(): void {
    this.categoryService.getAll(true).subscribe({
      next: (categories) => {
        this.categories = categories;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error loading categories:', err);
      }
    });
  }

  loadSubcategories(): void {
    this.loading = true;
    this.error = '';

    this.subcategoryService.getAll({
      categoryId: this.filterCategoryId ?? undefined,
      includeInactive: this.includeInactive
    }).subscribe({
      next: (subcategories) => {
        this.subcategories = subcategories;
        this.applyFilter();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar subcategorías');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Category options for the create/edit form: active ones, plus the current parent when editing. */
  get formCategories(): CategoryDto[] {
    return this.categories.filter(c => c.isActive || c.id === this.selectedSubcategory?.categoryId);
  }

  applyFilter(): void {
    let filtered = this.subcategories;

    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(sub =>
        sub.name.toLowerCase().includes(term) ||
        sub.slug.toLowerCase().includes(term) ||
        (sub.description ?? '').toLowerCase().includes(term)
      );
    }

    this.totalPages = Math.ceil(filtered.length / this.pageSize);
    if (this.currentPage > this.totalPages) this.currentPage = Math.max(1, this.totalPages);
    const start = (this.currentPage - 1) * this.pageSize;
    this.filteredSubcategories = filtered.slice(start, start + this.pageSize);
  }

  onSearch(): void {
    this.currentPage = 1;
    this.applyFilter();
  }

  /** The category filter is applied by the API (`?categoryId=`). */
  onFilterCategory(): void {
    this.currentPage = 1;
    this.loadSubcategories();
  }

  onToggleInactive(): void {
    this.currentPage = 1;
    this.loadSubcategories();
  }

  changePage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.applyFilter();
    }
  }

  getCategoryName(categoryId: number): string {
    const category = this.categories.find(c => c.id === categoryId);
    return category ? category.name : 'Sin categoría';
  }

  openCreateModal(): void {
    this.modalMode = 'create';
    this.selectedSubcategory = null;
    this.formData = { categoryId: this.filterCategoryId ?? this.formCategories[0]?.id ?? 0, name: '', slug: '', description: '' };
    this.modalError = '';
    this.showModal = true;
  }

  openEditModal(subcategory: SubCategoryDto): void {
    this.modalMode = 'edit';
    this.selectedSubcategory = subcategory;
    this.formData = {
      categoryId: subcategory.categoryId,
      name: subcategory.name,
      slug: subcategory.slug,
      description: subcategory.description ?? ''
    };
    this.modalError = '';
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.selectedSubcategory = null;
    this.modalError = '';
  }

  saveSubcategory(): void {
    const request: SubCategoryRequest = {
      categoryId: this.formData.categoryId,
      name: this.formData.name.trim(),
      description: this.formData.description.trim()
    };
    // Without a slug the API derives it from the name (create) or keeps the current one (update).
    const slug = this.formData.slug.trim();
    if (slug) request.slug = slug;

    this.saving = true;
    this.modalError = '';

    if (this.modalMode === 'create') {
      this.subcategoryService.create(request).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(err, 'Error al crear subcategoría')
      });
    } else if (this.selectedSubcategory) {
      this.subcategoryService.update(this.selectedSubcategory.id, request).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(err, 'Error al actualizar subcategoría')
      });
    }
  }

  private onSaved(): void {
    this.saving = false;
    this.closeModal();
    this.loadSubcategories();
  }

  private onSaveError(err: unknown, fallback: string): void {
    this.saving = false;
    this.modalError = getErrorMessage(err, fallback);
    this.cdr.detectChanges();
  }

  /** Activate or deactivate through PATCH /api/subcategories/{id}/status. */
  toggleStatus(subcategory: SubCategoryDto): void {
    this.error = '';
    this.subcategoryService.setStatus(subcategory.id, !subcategory.isActive).subscribe({
      next: () => this.loadSubcategories(),
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cambiar el estado de la subcategoría');
        this.cdr.detectChanges();
      }
    });
  }

  confirmArchive(subcategory: SubCategoryDto): void {
    this.subcategoryToArchive = subcategory;
    this.showArchiveConfirm = true;
  }

  cancelArchive(): void {
    this.subcategoryToArchive = null;
    this.showArchiveConfirm = false;
  }

  /** DELETE archives the subcategory (isActive = false); it is never removed. */
  archiveSubcategory(): void {
    if (!this.subcategoryToArchive) return;

    this.subcategoryService.archive(this.subcategoryToArchive.id).subscribe({
      next: () => {
        this.cancelArchive();
        this.loadSubcategories();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al archivar subcategoría');
        this.cancelArchive();
        this.cdr.detectChanges();
      }
    });
  }

  getPages(): number[] {
    const pages: number[] = [];
    const maxVisiblePages = 5;
    let startPage = Math.max(1, this.currentPage - Math.floor(maxVisiblePages / 2));
    let endPage = Math.min(this.totalPages, startPage + maxVisiblePages - 1);

    if (endPage - startPage + 1 < maxVisiblePages) {
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }
    return pages;
  }
}
