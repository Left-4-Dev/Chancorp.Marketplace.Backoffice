/** `reference` lookups are read through `ReferenceService`; ids are small integers. */

export type ProviderStatus = 'pending' | 'approved' | 'suspended';

/** Status an admin can set with PATCH `/api/providers/{id}/status` (`pending` is never set by the API). */
export type ProviderStatusChange = 'approved' | 'suspended';

/** Listing card of GET `/api/providers` (and the public detail). */
export interface ProviderListItemDto {
  id: number;
  legalName: string;
  tradeName: string | null;
  providerType: string | null;
  sector: string | null;
  countryId: number;
  website: string | null;
  status: ProviderStatus;
}

/** Full provider (admin or owner): GET `/api/providers/{id}`, GET/PUT `/api/providers/me`. */
export interface ProviderDto extends ProviderListItemDto {
  userId: number;
  email: string;
  documentTypeId: number;
  documentNumber: string;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Fields of PUT `/api/providers/{id}` and PUT `/api/providers/me`; PUT replaces every field. */
export interface ProviderInput {
  legalName: string;
  tradeName?: string | null;
  providerType?: string | null;
  sector?: string | null;
  documentTypeId: number;
  documentNumber: string;
  phone?: string | null;
  countryId: number;
  website?: string | null;
}

/** Body of POST `/api/providers` (admin): the input plus the account email. */
export interface CreateProviderRequest extends ProviderInput {
  email: string;
}

/** Body of PATCH `/api/providers/{id}/status`. */
export interface ProviderStatusRequest {
  status: ProviderStatusChange;
}

/** Query of GET `/api/providers`. `status` only applies to admins; anyone else gets approved providers. */
export interface ProviderListQuery {
  status?: ProviderStatus | '';
  after?: string | number | null;
  limit?: number;
}
