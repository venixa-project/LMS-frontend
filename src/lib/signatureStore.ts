// ============================================================
// LMS - Digital Signature Store (Zustand, Backend-Backed)
// Manages creator authorized signatory profiles, signature image assets,
// and tenant-scoped approved institution signatories.
// ============================================================
import { create } from 'zustand';
import { apiClient } from './apiClient';
import { UserSignatureSettings, User } from '../types';

export interface ApprovedSignatory {
  id: string;
  userId?: string;
  name: string;
  designation: string;
  department?: string;
  signatureImage?: string;
  isDefault?: boolean;
}

interface SignatureStoreState {
  userSignatures: Record<string, UserSignatureSettings>;
  approvedSignatories: ApprovedSignatory[];
  loadedTenantId: string | null;

  // Actions
  getUserSignature: (userId: string) => UserSignatureSettings | undefined;
  fetchUserSignature: (userId: string) => Promise<UserSignatureSettings | undefined>;
  fetchApprovedSignatories: (tenantId?: string | null) => Promise<ApprovedSignatory[]>;
  saveUserSignature: (userId: string, settings: UserSignatureSettings) => void;
  getApprovedSignatories: () => ApprovedSignatory[];
  addApprovedSignatory: (signatory: ApprovedSignatory) => void;
  clearSignatures: () => void;
  hasConfiguredSignature: (user?: User | null) => boolean;
  getDefaultSignatoryForUser: (user?: User | null) => {
    name: string;
    designation: string;
    signatureImage?: string;
    isConfigured: boolean;
  };
}

export const useSignatureStore = create<SignatureStoreState>((set, get) => ({
  userSignatures: {},
  approvedSignatories: [],
  loadedTenantId: null,

  getUserSignature: (userId: string) => {
    return get().userSignatures[userId];
  },

  fetchUserSignature: async (userId: string) => {
    try {
      const res = await apiClient.get<any>('/auth/signature', undefined, 0);
      if (res?.success && res.data) {
        const mapped: UserSignatureSettings = {
          signatoryName: res.data.signatoryName || '',
          designationTitle: res.data.designationTitle || '',
          signatureImage: res.data.signatureImageUrl || res.data.signatureImage || undefined,
          isConfigured: Boolean(
            res.data.isConfigured &&
              res.data.signatoryName &&
              (res.data.signatureImageUrl || res.data.signatureImage)
          ),
          configuredAt: res.data.updatedAt || new Date().toISOString(),
        };
        set({
          userSignatures: {
            ...get().userSignatures,
            [userId]: mapped,
          },
        });
        return mapped;
      }
    } catch (err) {
      console.warn('Failed to fetch user signature from backend:', err);
    }
    return get().userSignatures[userId];
  },

  fetchApprovedSignatories: async (tenantId?: string | null) => {
    if (tenantId && get().loadedTenantId && get().loadedTenantId !== tenantId) {
      set({ userSignatures: {}, approvedSignatories: [], loadedTenantId: tenantId });
    }
    try {
      const res = await apiClient.get<any[]>('/auth/signatories', undefined, 0);
      if (res?.success && Array.isArray(res.data)) {
        const mapped: ApprovedSignatory[] = res.data
          .filter((row: any) => row && row.signatoryName)
          .map((row: any) => ({
            id: row.id,
            userId: row.userId,
            name: row.signatoryName || row.user?.displayName || '',
            designation: row.designationTitle || row.user?.activeRole || 'Faculty',
            department: row.user?.department?.name || undefined,
            signatureImage: row.signatureImageUrl || undefined,
            isDefault: Boolean(row.isDefault),
          }));
        set({
          approvedSignatories: mapped,
          loadedTenantId: tenantId ?? get().loadedTenantId,
        });
        return mapped;
      }
    } catch (err) {
      console.warn('Failed to fetch approved signatories from backend:', err);
    }
    return get().approvedSignatories;
  },

  saveUserSignature: (userId: string, settings: UserSignatureSettings) => {
    const updated = {
      ...get().userSignatures,
      [userId]: {
        ...settings,
        isConfigured: Boolean(settings.signatoryName && settings.signatureImage),
        lastUpdated: new Date().toISOString(),
      },
    };
    set({ userSignatures: updated });

    if (settings.signatoryName && settings.designationTitle) {
      apiClient
        .put('/auth/signature', {
          signatoryName: settings.signatoryName,
          designationTitle: settings.designationTitle,
          signatureImageUrl: settings.signatureImage,
        })
        .catch((err) => {
          console.warn('Failed to persist signature to PostgreSQL:', err);
        });
    }
  },

  getApprovedSignatories: () => {
    return get().approvedSignatories;
  },

  addApprovedSignatory: (signatory: ApprovedSignatory) => {
    set((state) => ({
      approvedSignatories: [...state.approvedSignatories, signatory],
    }));
  },

  clearSignatures: () => {
    set({ userSignatures: {}, approvedSignatories: [], loadedTenantId: null });
  },

  hasConfiguredSignature: (user?: User | null) => {
    if (!user) return false;
    const sig = get().userSignatures[user.id] || user.signatureSettings;
    return Boolean(sig && sig.isConfigured && sig.signatureImage);
  },

  getDefaultSignatoryForUser: (user?: User | null) => {
    if (!user) {
      return {
        name: '',
        designation: 'Authorized Signatory',
        signatureImage: undefined,
        isConfigured: false,
      };
    }

    const sig = get().userSignatures[user.id] || user.signatureSettings;
    if (sig && sig.isConfigured) {
      return {
        name: sig.signatoryName,
        designation: sig.designationTitle,
        signatureImage: sig.signatureImage,
        isConfigured: true,
      };
    }

    return {
      name: user.displayName || `${user.firstName} ${user.lastName}`.trim(),
      designation: user.activeRole === 'trainer' ? 'Lead Faculty' : 'Course Creator',
      signatureImage: undefined,
      isConfigured: false,
    };
  },
}));
