import { apiClient, buildFullUrl } from './apiClient';
import { AUTH_SESSION_KEY } from './authConstants';

export type LessonStatus = 'draft' | 'published';
export type DocumentCategoryGroup = 'study_materials' | 'long_questions';

export const STUDY_MATERIAL_CATEGORIES = [
  'Study Notes',
  'Tutorials',
  'Reference Documents',
  'Learning Resources',
  'Other',
] as const;

export const LONG_QUESTION_CATEGORIES = [
  'Descriptive Questions',
  'Essay Questions',
  'Long Answer Question Papers',
  'Other Question Documents',
] as const;

export interface QuestionBankDocumentItem {
  id: string;
  tenantId: string;
  questionBankId: string;
  lessonId: string;
  title: string;
  description?: string | null;
  categoryGroup: DocumentCategoryGroup;
  category: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy?: string | null;
  uploadedByName?: string | null;
  status: LessonStatus;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankLessonItem {
  id: string;
  tenantId: string;
  questionBankId: string;
  title: string;
  description?: string | null;
  lessonOrder: number;
  status: LessonStatus;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  documents: QuestionBankDocumentItem[];
  bankName?: string;
}

export interface StudentCourseMaterialsResponse {
  courseId: string;
  courseTitle: string;
  banks: Array<{ id: string; name: string; subject: string; courseId?: string | null }>;
  lessons: QuestionBankLessonItem[];
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  let parsed: any = null;
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
    if (raw) {
      parsed = JSON.parse(raw);
      if (parsed?.token) headers['Authorization'] = `Bearer ${parsed.token}`;
    }
    const tenantId =
      localStorage.getItem('venilearn_active_tenant_id') ||
      sessionStorage.getItem('venilearn_active_org_id') ||
      localStorage.getItem('venilearn_active_org_id') ||
      parsed?.tenantId ||
      parsed?.user?.tenantId ||
      'ac807a3b-9a16-463c-9bc6-242e2c00d550';
    if (tenantId) {
      headers['X-Tenant-Id'] = tenantId;
    }
  } catch {
    headers['X-Tenant-Id'] = 'ac807a3b-9a16-463c-9bc6-242e2c00d550';
  }
  return headers;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const questionBankMaterialsApi = {
  async linkCourse(bankId: string, courseId: string | null) {
    const res = await apiClient.patch<any>(`/question-banks/${bankId}/course`, { courseId });
    return res.data;
  },

  async listLessons(bankId: string): Promise<QuestionBankLessonItem[]> {
    const res = await apiClient.get<QuestionBankLessonItem[]>(`/question-banks/${bankId}/lessons`);
    return Array.isArray(res.data) ? res.data : [];
  },

  async createLesson(
    bankId: string,
    payload: { title: string; description?: string; lessonOrder?: number; status?: LessonStatus }
  ): Promise<QuestionBankLessonItem> {
    const res = await apiClient.post<QuestionBankLessonItem>(`/question-banks/${bankId}/lessons`, payload);
    return res.data;
  },

  async updateLesson(
    bankId: string,
    lessonId: string,
    payload: { title?: string; description?: string; lessonOrder?: number; status?: LessonStatus }
  ): Promise<QuestionBankLessonItem> {
    const res = await apiClient.patch<QuestionBankLessonItem>(
      `/question-banks/${bankId}/lessons/${lessonId}`,
      payload
    );
    return res.data;
  },

  async reorderLessons(bankId: string, orderedLessonIds: string[]): Promise<QuestionBankLessonItem[]> {
    const res = await apiClient.patch<QuestionBankLessonItem[]>(
      `/question-banks/${bankId}/lessons/reorder`,
      { orderedLessonIds }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async deleteLesson(bankId: string, lessonId: string) {
    const res = await apiClient.delete(`/question-banks/${bankId}/lessons/${lessonId}`);
    return res.data;
  },

  uploadDocumentsWithProgress(
    bankId: string,
    lessonId: string,
    files: File[],
    metadata: {
      title?: string;
      description?: string;
      categoryGroup: DocumentCategoryGroup;
      category: string;
      status: LessonStatus;
    },
    onProgress?: (percent: number) => void
  ): Promise<QuestionBankDocumentItem[]> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      files.forEach((file) => formData.append('files', file));
      if (metadata.title) formData.append('title', metadata.title);
      if (metadata.description) formData.append('description', metadata.description);
      formData.append('categoryGroup', metadata.categoryGroup);
      formData.append('category', metadata.category);
      formData.append('status', metadata.status);

      const xhr = new XMLHttpRequest();
      const url = buildFullUrl(`/api/v1/question-banks/${bankId}/lessons/${lessonId}/documents`);
      xhr.open('POST', url, true);

      const headers = getAuthHeaders();
      Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && parsed.success !== false) {
            onProgress?.(100);
            resolve(Array.isArray(parsed.data) ? parsed.data : []);
          } else {
            reject(new Error(parsed.message || `Upload failed with status ${xhr.status}`));
          }
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading PDF. Please retry.'));
      xhr.ontimeout = () => reject(new Error('Upload timed out. Please check your connection and retry.'));
      xhr.send(formData);
    });
  },

  async updateDocument(
    docId: string,
    payload: {
      title?: string;
      description?: string;
      categoryGroup?: DocumentCategoryGroup;
      category?: string;
      status?: LessonStatus;
    }
  ): Promise<QuestionBankDocumentItem> {
    const res = await apiClient.patch<QuestionBankDocumentItem>(`/question-banks/documents/${docId}`, payload);
    return res.data;
  },

  replaceDocumentFileWithProgress(
    docId: string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<QuestionBankDocumentItem> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);

      const xhr = new XMLHttpRequest();
      const url = buildFullUrl(`/api/v1/question-banks/documents/${docId}/file`);
      xhr.open('PUT', url, true);

      const headers = getAuthHeaders();
      Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && onProgress) {
          onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && parsed.success !== false) {
            onProgress?.(100);
            resolve(parsed.data);
          } else {
            reject(new Error(parsed.message || `Replacement failed with status ${xhr.status}`));
          }
        } catch {
          reject(new Error(`Replacement failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while replacing PDF. Please retry.'));
      xhr.send(formData);
    });
  },

  async deleteDocument(docId: string) {
    const res = await apiClient.delete(`/question-banks/documents/${docId}`);
    return res.data;
  },

  async fetchDocumentBuffer(docId: string): Promise<ArrayBuffer> {
    const url = buildFullUrl(`/api/v1/question-banks/documents/${docId}/content`);
    const response = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      let errMsg = `Failed to load PDF (${response.status})`;
      try {
        const json = await response.json();
        if (json?.message) errMsg = json.message;
      } catch {}
      throw new Error(errMsg);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('pdf') && !contentType.includes('octet-stream')) {
      throw new Error('Server returned an unexpected non-PDF response.');
    }
    return response.arrayBuffer();
  },

  async downloadDocument(docId: string, fileName: string): Promise<void> {
    const url = buildFullUrl(`/api/v1/question-banks/documents/${docId}/content?download=1`);
    const response = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      let errMsg = `Download failed (${response.status})`;
      try {
        const json = await response.json();
        if (json?.message) errMsg = json.message;
      } catch {}
      throw new Error(errMsg);
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      throw new Error('Invalid response received instead of PDF file.');
    }

    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  },

  async getStudentCourseMaterials(courseId: string): Promise<StudentCourseMaterialsResponse> {
    const res = await apiClient.get<StudentCourseMaterialsResponse>(
      `/question-banks/student/course/${courseId}/materials`
    );
    return res.data;
  },
};
