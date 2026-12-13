import { Component, ChangeDetectorRef, OnInit } from '@angular/core';
import { RoleService } from '../../core/services/role.service';
import { ProviderService } from '../../core/services/provider.service';
import { ReferenceService } from '../../core/services/reference.service';
import { CountryDto, DocumentTypeDto, ProviderDto, ProviderInput } from '../../core/models';
import { getErrorMessage } from '../../core/utils/http-error';

/** Editable copy of the provider; text fields stay strings so inputs never bind to null. */
interface ProfileForm {
  legalName: string;
  tradeName: string;
  providerType: string;
  sector: string;
  documentTypeId: number | null;
  documentNumber: string;
  phone: string;
  countryId: number | null;
  website: string;
}

@Component({
  selector: 'app-provider-profile',
  templateUrl: './provider-profile.component.html',
  styleUrls: ['./provider-profile.component.scss'],
  standalone: false
})
export class ProviderProfileComponent implements OnInit {
  provider: ProviderDto | null = null;
  editForm: ProfileForm = this.emptyForm();
  countries: CountryDto[] = [];
  documentTypes: DocumentTypeDto[] = [];
  isEditing = false;
  isLoading = true;
  isSaving = false;
  successMessage = '';
  errorMessage = '';

  constructor(
    private providerService: ProviderService,
    private referenceService: ReferenceService,
    private roleService: RoleService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.referenceService.getOperatingCountries().subscribe({
      next: (countries) => {
        this.countries = countries;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error loading countries:', err)
    });
    this.loadProfile();
  }

  private emptyForm(): ProfileForm {
    return {
      legalName: '',
      tradeName: '',
      providerType: '',
      sector: '',
      documentTypeId: null,
      documentNumber: '',
      phone: '',
      countryId: null,
      website: ''
    };
  }

  /** Reads the caller's own provider through GET /api/providers/me (never by user id). */
  loadProfile(): void {
    this.isLoading = true;
    this.providerService.getMine().subscribe({
      next: (provider) => {
        this.provider = provider;
        this.loadDocumentTypes(provider.countryId);
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.errorMessage = getErrorMessage(err, 'Error al cargar el perfil');
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadDocumentTypes(countryId: number | null): void {
    this.documentTypes = [];
    if (!countryId) return;

    this.referenceService.getDocumentTypes(countryId).subscribe({
      next: (types) => {
        this.documentTypes = types;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error loading document types:', err)
    });
  }

  displayName(): string {
    return this.provider?.tradeName?.trim() || this.provider?.legalName || '';
  }

  countryName(countryId: number | null | undefined): string {
    if (!countryId) return '';
    return this.countries.find(c => c.id === countryId)?.name ?? `#${countryId}`;
  }

  documentTypeName(documentTypeId: number | null | undefined): string {
    if (!documentTypeId) return '';
    const type = this.documentTypes.find(t => t.id === documentTypeId);
    return type ? `${type.code} - ${type.name}` : `#${documentTypeId}`;
  }

  onCountryChange(): void {
    this.editForm.documentTypeId = null;
    this.loadDocumentTypes(this.editForm.countryId);
  }

  toggleEdit(): void {
    if (!this.provider) return;
    this.isEditing = true;
    this.successMessage = '';
    this.errorMessage = '';
    this.editForm = {
      legalName: this.provider.legalName,
      tradeName: this.provider.tradeName ?? '',
      providerType: this.provider.providerType ?? '',
      sector: this.provider.sector ?? '',
      documentTypeId: this.provider.documentTypeId,
      documentNumber: this.provider.documentNumber,
      phone: this.provider.phone ?? '',
      countryId: this.provider.countryId,
      website: this.provider.website ?? ''
    };
  }

  cancelEdit(): void {
    this.isEditing = false;
    this.editForm = this.emptyForm();
    this.errorMessage = '';
    // The country may have been changed while editing: restore its document types.
    this.loadDocumentTypes(this.provider?.countryId ?? null);
  }

  canSave(): boolean {
    const f = this.editForm;
    return !!f.legalName.trim() && !!f.countryId && !!f.documentTypeId && !!f.documentNumber.trim();
  }

  /** PUT /api/providers/me replaces every field, so the whole form is sent. */
  saveProfile(): void {
    if (!this.provider || !this.canSave() || this.isSaving) return;
    this.isSaving = true;
    this.errorMessage = '';

    const f = this.editForm;
    const optional = (value: string) => value.trim() || null;
    const request: ProviderInput = {
      legalName: f.legalName.trim(),
      tradeName: optional(f.tradeName),
      providerType: optional(f.providerType),
      sector: optional(f.sector),
      documentTypeId: f.documentTypeId!,
      documentNumber: f.documentNumber.trim(),
      phone: optional(f.phone),
      countryId: f.countryId!,
      website: optional(f.website)
    };

    this.providerService.updateMine(request).subscribe({
      next: (updated) => {
        this.successMessage = 'Perfil actualizado correctamente';
        this.isEditing = false;
        this.provider = updated;
        this.loadDocumentTypes(updated.countryId);
        this.roleService.updateDisplayName(updated.tradeName?.trim() || updated.legalName);
        this.isSaving = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.errorMessage = getErrorMessage(err, 'Error al guardar el perfil');
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }
}
