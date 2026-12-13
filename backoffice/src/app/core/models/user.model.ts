/** Item of GET `/api/users` (Users API, admin). */
export interface UserListItemDto {
  id: number;
  email: string;
  status: string;
  roles: string[];
  clientId: number | null;
  providerId: number | null;
  createdAt: string;
}
