import { create } from 'zustand';
import { apiClient } from './apiClient';

export interface OrganizationDomain {
  id: string;
  tenantId?: string;
  name: string;
  code: string;
  description?: string | null;
  status: 'active' | 'inactive' | string;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_COURSE_CATEGORIES: string[] = [
  'Frontend Development',
  'Backend Development',
  'Data Science & ML',
  'DevOps & Cloud',
  'AI & Deep Learning',
  'Cybersecurity',
  'System Architecture',
];

const STORAGE_KEY_DOMAINS = 'venilearn_org_domains';

function loadCachedDomains(): OrganizationDomain[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DOMAINS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveCachedDomains(domains: OrganizationDomain[]) {
  try {
    localStorage.setItem(STORAGE_KEY_DOMAINS, JSON.stringify(domains));
  } catch {
    // ignore storage errors
  }
}

interface DomainStoreState {
  domains: OrganizationDomain[];
  isLoading: boolean;
  error: string | null;
  hasFetched: boolean;

  fetchDomains: (force?: boolean) => Promise<OrganizationDomain[]>;
  createDomain: (input: { name: string; code?: string; description?: string }) => Promise<{
    success: boolean;
    domain?: OrganizationDomain;
    message: string;
  }>;
  updateDomain: (
    id: string,
    updates: { name?: string; code?: string; description?: string; status?: string }
  ) => Promise<{
    success: boolean;
    domain?: OrganizationDomain;
    message: string;
  }>;
  deleteDomain: (id: string) => Promise<{ success: boolean; message: string }>;
  getAllCategoryNames: (extraCategories?: string[]) => string[];
}

export const useDomainStore = create<DomainStoreState>((set, get) => ({
  domains: loadCachedDomains(),
  isLoading: false,
  error: null,
  hasFetched: false,

  fetchDomains: async (force = false) => {
    if (get().isLoading) return get().domains;
    if (get().hasFetched && !force) return get().domains;

    set({ isLoading: true, error: null });
    try {
      const res = await apiClient.get<OrganizationDomain[]>('/admin/organisation/domains');
      const items = Array.isArray(res.data) ? res.data : [];
      saveCachedDomains(items);
      set({ domains: items, isLoading: false, hasFetched: true });
      return items;
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to load categories & domains';
      set({ isLoading: false, error: msg });
      return get().domains;
    }
  },

  createDomain: async (input) => {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      return { success: false, message: 'Category / Domain name is required.' };
    }

    const existingLocal = get().domains.find(
      (d) => d.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (existingLocal) {
      return {
        success: false,
        message: `Category / Domain "${trimmedName}" already exists.`,
      };
    }

    try {
      const res = await apiClient.post<OrganizationDomain>('/admin/organisation/domains', {
        name: trimmedName,
        code: input.code?.trim().toUpperCase(),
        description: input.description?.trim(),
      });
      const created = res.data;
      if (!created) {
        return { success: false, message: 'Failed to create Category / Domain.' };
      }
      const next = [created, ...get().domains.filter((d) => d.id !== created.id)];
      saveCachedDomains(next);
      set({ domains: next, hasFetched: true });
      return {
        success: true,
        domain: created,
        message: `Category / Domain "${created.name}" created successfully.`,
      };
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to create Category / Domain.';
      return { success: false, message: msg };
    }
  },

  updateDomain: async (id, updates) => {
    try {
      const res = await apiClient.patch<OrganizationDomain>(`/admin/organisation/domains/${id}`, updates);
      const updated = res.data;
      if (!updated) {
        return { success: false, message: 'Failed to update Category / Domain.' };
      }
      const next = get().domains.map((d) => (d.id === id ? updated : d));
      saveCachedDomains(next);
      set({ domains: next });
      return {
        success: true,
        domain: updated,
        message: `Category / Domain "${updated.name}" updated.`,
      };
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to update Category / Domain.';
      return { success: false, message: msg };
    }
  },

  deleteDomain: async (id) => {
    try {
      await apiClient.delete(`/admin/organisation/domains/${id}`);
      const next = get().domains.filter((d) => d.id !== id);
      saveCachedDomains(next);
      set({ domains: next });
      return { success: true, message: 'Category / Domain deleted.' };
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to delete Category / Domain.';
      return { success: false, message: msg };
    }
  },

  getAllCategoryNames: (extraCategories = []) => {
    const activeDomains = get()
      .domains.filter((d) => d.status !== 'inactive')
      .map((d) => d.name.trim())
      .filter(Boolean);

    const seen = new Set<string>();
    const result: string[] = [];

    const addIfUnique = (name: string) => {
      const trimmed = (name || '').trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(trimmed);
      }
    };

    activeDomains.forEach(addIfUnique);
    DEFAULT_COURSE_CATEGORIES.forEach(addIfUnique);
    extraCategories.forEach(addIfUnique);

    return result;
  },
}));
