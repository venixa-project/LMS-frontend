// ============================================================
// LMS - Organisation Branding Hook & Persistence Store
// Single source of truth for global company branding (Logo & Name)
// Syncs in real-time between Company Profile editor, Topbar, and Sidebar
// ============================================================
import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from './store';
import { apiClient, hasBackendAccessToken } from './apiClient';

export const STORAGE_KEY_COMPANY = 'venilearn_company';

export interface CompanyBrandingData {
  id?: string;
  name?: string;
  tradeName?: string;
  code?: string;
  logo?: string;
  website?: string;
  timezone?: string;
  status?: string;
}

export const defaultCompanyBranding: CompanyBrandingData = {
  id: 'comp-1',
  name: 'VeniLearn Academic Institution',
  tradeName: 'VeniLearn Academic Institution',
  code: 'VENI-001',
  logo: '/logo.png',
  website: 'https://venilearn.com',
  timezone: 'Asia/Kolkata',
  status: 'Active',
};

// In-memory only (per-orgId) — never persisted in localStorage to avoid cross-institution leaks
const memoryBrandingByOrg = new Map<string, CompanyBrandingData>();
const inFlightFetchByOrg = new Map<string, Promise<void>>();

function purgeLegacyLocalStorageBranding(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY_COMPANY);
    localStorage.removeItem('venilearn_branding_version');
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`${STORAGE_KEY_COMPANY}_`))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

export function clearCompanyBrandingCache(): void {
  memoryBrandingByOrg.clear();
  purgeLegacyLocalStorageBranding();
}

export function getFallbackForOrg(_orgId?: string): CompanyBrandingData {
  return defaultCompanyBranding;
}

export function getSavedCompanyBranding(orgId?: string): CompanyBrandingData {
  purgeLegacyLocalStorageBranding();
  const effectiveOrgId = orgId || sessionStorage.getItem('venilearn_active_org_id') || '';
  if (effectiveOrgId && memoryBrandingByOrg.has(effectiveOrgId)) {
    return { ...defaultCompanyBranding, ...memoryBrandingByOrg.get(effectiveOrgId) };
  }
  return defaultCompanyBranding;
}

/**
 * Updates in-memory company branding for the active org and broadcasts update event.
 */
export function saveCompanyBranding(updates: Partial<CompanyBrandingData>, orgId?: string): CompanyBrandingData {
  purgeLegacyLocalStorageBranding();
  const effectiveOrgId = orgId || sessionStorage.getItem('venilearn_active_org_id') || 'default';
  const current = memoryBrandingByOrg.get(effectiveOrgId) || defaultCompanyBranding;
  const next = { ...current, ...updates };
  memoryBrandingByOrg.set(effectiveOrgId, next);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('venilearn_company_updated', { detail: next }));
  }
  return next;
}

export interface UseOrganisationBrandingReturn {
  companyName: string;
  legalName: string;
  companyLogo: string;
  hasCustomLogo: boolean;
  companyCode: string;
  companyTimezone: string;
  rawCompany: CompanyBrandingData;
  isPlatformAdmin: boolean;
  updateBranding: (updates: Partial<CompanyBrandingData>) => void;
}

/**
 * Shared React hook for organization branding across Navbar, Sidebar, and Company Profile
 */
export function useOrganisationBranding(orgIdOverride?: string): UseOrganisationBrandingReturn {
  const { user } = useAuthStore();
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const effectiveOrgId = orgIdOverride || (isPlatformAdmin ? sessionStorage.getItem('venilearn_active_org_id') || '' : (user as any)?.tenantId || user?.organizationId || '');

  const [branding, setBranding] = useState<CompanyBrandingData>(() => getSavedCompanyBranding(effectiveOrgId));

  useEffect(() => {
    setBranding(getSavedCompanyBranding(effectiveOrgId));
    if (!effectiveOrgId || !hasBackendAccessToken()) return;
    if (memoryBrandingByOrg.has(effectiveOrgId)) return;

    let pending = inFlightFetchByOrg.get(effectiveOrgId);
    if (!pending) {
      pending = apiClient
        .get<any>('/admin/organisation/company-profile')
        .then((res) => {
          const p = res?.data;
          if (p) {
            saveCompanyBranding(
              {
                id: p.id || effectiveOrgId,
                name: p.legalName || p.name || defaultCompanyBranding.name,
                tradeName: p.tradeName || p.legalName || p.name || defaultCompanyBranding.tradeName,
                code: p.code || defaultCompanyBranding.code,
                logo: p.logoUrl || p.logo || '/logo.png',
                website: p.website || defaultCompanyBranding.website,
                timezone: p.timezone || defaultCompanyBranding.timezone,
                status: 'Active',
              },
              effectiveOrgId
            );
          }
        })
        .catch(() => { })
        .finally(() => {
          inFlightFetchByOrg.delete(effectiveOrgId);
        });
      inFlightFetchByOrg.set(effectiveOrgId, pending);
    }
  }, [effectiveOrgId]);

  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<CompanyBrandingData>;
      if (customEvent.detail) {
        setBranding(customEvent.detail);
      } else {
        const currentOrg = orgIdOverride || (isPlatformAdmin ? sessionStorage.getItem('venilearn_active_org_id') || 'org-001' : user?.organizationId || 'org-001');
        setBranding(getSavedCompanyBranding(currentOrg));
      }
    };

    const handleOrgSwitch = (e: Event) => {
      const customEvent = e as CustomEvent<{ orgId: string }>;
      const nextOrg = customEvent.detail?.orgId || 'org-001';
      setBranding(getSavedCompanyBranding(nextOrg));
    };

    window.addEventListener('venilearn_company_updated', handleUpdate);
    window.addEventListener('venilearn_org_switched', handleOrgSwitch);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('venilearn_company_updated', handleUpdate);
      window.removeEventListener('venilearn_org_switched', handleOrgSwitch);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [effectiveOrgId, isPlatformAdmin, orgIdOverride, user?.organizationId]);

  const updateBranding = useCallback(
    (updates: Partial<CompanyBrandingData>) => {
      const saved = saveCompanyBranding(updates, effectiveOrgId);
      setBranding(saved);
    },
    [effectiveOrgId]
  );

  const companyName = branding.tradeName || branding.name || 'VeniLearn Academic Institution';
  const legalName = branding.name || 'VeniLearn Academic Institution';
  const companyLogo = branding.logo || '/logo.png';
  const hasCustomLogo = Boolean(companyLogo && companyLogo.trim().length > 0 && companyLogo !== '/logo.png');
  const companyCode = branding.code || 'VENI-001';
  const companyTimezone = branding.timezone || 'Asia/Kolkata';

  return {
    companyName,
    legalName,
    companyLogo,
    hasCustomLogo,
    companyCode,
    companyTimezone,
    rawCompany: branding,
    isPlatformAdmin,
    updateBranding,
  };
}
