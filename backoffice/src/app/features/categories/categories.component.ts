import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CategoryDto, CategoryRequest } from '../../core/models';
import { CategoryService } from '../../core/services';
import { getErrorMessage } from '../../core/utils/http-error';

@Component({
  selector: 'app-categories',
  templateUrl: './categories.component.html',
  styleUrls: ['./categories.component.scss'],
  standalone: false
})
export class CategoriesComponent implements OnInit {
  categories: CategoryDto[] = [];
  filteredCategories: CategoryDto[] = [];
  loading = false;
  error = '';

  // Paginación (la API devuelve la lista completa; se pagina en el cliente)
  currentPage = 1;
  pageSize = 10;
  totalPages = 1;

  // Filtros
  searchTerm = '';
  includeInactive = true;

  // Modal
  showModal = false;
  modalMode: 'create' | 'edit' = 'create';
  modalError = '';
  saving = false;
  selectedCategory: CategoryDto | null = null;

  // Formulario
  formData = { name: '', slug: '', description: '' };

  // Confirmación de archivado
  showArchiveConfirm = false;
  categoryToArchive: CategoryDto | null = null;

  constructor(
    private categoryService: CategoryService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading = true;
    this.error = '';

    this.categoryService.getAll(this.includeInactive).subscribe({
      next: (categories) => {
        this.categories = categories;
        this.applyFilter();
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cargar categorías');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  applyFilter(): void {
    let filtered = this.categories;

    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = this.categories.filter(cat =>
        cat.name.toLowerCase().includes(term) ||
        cat.slug.toLowerCase().includes(term) ||
        (cat.description ?? '').toLowerCase().includes(term)
      );
    }

    this.totalPages = Math.ceil(filtered.length / this.pageSize);
    if (this.currentPage > this.totalPages) this.currentPage = Math.max(1, this.totalPages);
    const start = (this.currentPage - 1) * this.pageSize;
    this.filteredCategories = filtered.slice(start, start + this.pageSize);
  }

  onSearch(): void {
    this.currentPage = 1;
    this.applyFilter();
  }

  onToggleInactive(): void {
    this.currentPage = 1;
    this.loadCategories();
  }

  changePage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.applyFilter();
    }
  }

  openCreateModal(): void {
    this.modalMode = 'create';
    this.formData = { name: '', slug: '', description: '' };
    this.selectedCategory = null;
    this.modalError = '';
    this.showModal = true;
  }

  openEditModal(category: CategoryDto): void {
    this.modalMode = 'edit';
    this.selectedCategory = category;
    this.formData = {
      name: category.name,
      slug: category.slug,
      description: category.description ?? ''
    };
    this.modalError = '';
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.selectedCategory = null;
    this.modalError = '';
  }

  saveCategory(): void {
    const request: CategoryRequest = {
      name: this.formData.name.trim(),
      description: this.formData.description.trim()
    };
    // Without a slug the API derives it from the name (create) or keeps the current one (update).
    const slug = this.formData.slug.trim();
    if (slug) request.slug = slug;

    this.saving = true;
    this.modalError = '';

    if (this.modalMode === 'create') {
      this.categoryService.create(request).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(err, 'Error al crear categoría')
      });
    } else if (this.selectedCategory) {
      this.categoryService.update(this.selectedCategory.id, request).subscribe({
        next: () => this.onSaved(),
        error: (err) => this.onSaveError(err, 'Error al actualizar categoría')
      });
    }
  }

  private onSaved(): void {
    this.saving = false;
    this.closeModal();
    this.loadCategories();
  }

  private onSaveError(err: unknown, fallback: string): void {
    this.saving = false;
    this.modalError = getErrorMessage(err, fallback);
    this.cdr.detectChanges();
  }

  /** Activate or deactivate through PATCH /api/categories/{id}/status. */
  toggleStatus(category: CategoryDto): void {
    this.error = '';
    this.categoryService.setStatus(category.id, !category.isActive).subscribe({
      next: () => this.loadCategories(),
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al cambiar el estado de la categoría');
        this.cdr.detectChanges();
      }
    });
  }

  confirmArchive(category: CategoryDto): void {
    this.categoryToArchive = category;
    this.showArchiveConfirm = true;
  }

  cancelArchive(): void {
    this.categoryToArchive = null;
    this.showArchiveConfirm = false;
  }

  /** DELETE archives the category (isActive = false); it is never removed. */
  archiveCategory(): void {
    if (!this.categoryToArchive) return;

    this.categoryService.archive(this.categoryToArchive.id).subscribe({
      next: () => {
        this.cancelArchive();
        this.loadCategories();
      },
      error: (err) => {
        this.error = getErrorMessage(err, 'Error al archivar categoría');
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
