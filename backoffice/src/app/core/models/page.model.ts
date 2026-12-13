/**
 * Keyset page returned by every v2 list endpoint (`?after=<cursor>&limit=<n>`).
 * `nextCursor` is null on the last page; otherwise send it back unchanged as `after`.
 * It is opaque: Orders and Products answer strings, the Users API answers the last id
 * as a number. There is no total count, so do not build numbered paginators on top of it.
 */
export interface Page<T> {
  items: T[];
  nextCursor: string | number | null;
}
