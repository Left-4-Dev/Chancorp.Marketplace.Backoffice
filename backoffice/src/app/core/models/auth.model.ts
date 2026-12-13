/**
 * Response of POST /api/auth/sync and GET /api/auth/me (Users API v2).
 * `roles` are lowercase: `admin`, `provider`, `client`. An admin has no other role;
 * one account may be client and provider at the same time.
 */
export interface ProfileDto {
  userId: number;
  email: string;
  status: string;
  roles: string[];
  clientId: number | null;
  providerId: number | null;
}

/** Subset of GET /api/providers/me (`ProviderDto`) used to show the provider's name. */
export interface MyProviderDto {
  id: number;
  legalName: string;
  tradeName: string | null;
  status: string;
}
