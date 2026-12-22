export interface StoredAuthSession {
  userId?: string;
  email?: string;
  activeRole?: string;
  token?: string;
  refreshToken?: string;
  tenantId?: string;
  user?: { tenantId?: string };
}

export function readStoredAuthSession(
  key: string
): { session: StoredAuthSession; storage: Storage } | null {
  const storages: Storage[] = [];
  if (typeof sessionStorage !== 'undefined') storages.push(sessionStorage);
  if (typeof localStorage !== 'undefined') storages.push(localStorage);

  for (const storage of storages) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const session = JSON.parse(raw) as StoredAuthSession;
      if (session && typeof session === 'object') {
        return { session, storage };
      }
    } catch {
      continue;
    }
  }
  return null;
}
