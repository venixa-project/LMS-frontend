import React, { useEffect, useState } from 'react';
import { RotateCcw, Calendar, Building2, BookOpen, Download } from 'lucide-react';
import { useDashboardFilters } from '../context/DashboardFilterContext';
import { useTranslation } from 'react-i18next';
import { apiClient, buildFullUrl } from '../../lib/apiClient';
import { AUTH_SESSION_KEY } from '../../lib/authConstants';

interface DepartmentItem {
  id: string;
  name: string;
  parentId?: string | null;
}

export const GlobalDashboardFilters: React.FC = () => {
  const { t } = useTranslation('admin');
  const {
    departmentId,
    courseId,
    dateRange,
    startDate,
    endDate,
    isFiltered,
    availableCourses,
    setDepartmentId,
    setCourseId,
    setStartDate,
    setEndDate,
    resetFilters,
  } = useDashboardFilters();

  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const startInputRef = React.useRef<HTMLInputElement>(null);
  const endInputRef = React.useRef<HTMLInputElement>(null);

  const triggerStartCalendar = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      startInputRef.current?.showPicker?.();
    } catch {
      startInputRef.current?.focus();
    }
  };

  const triggerEndCalendar = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      endInputRef.current?.showPicker?.();
    } catch {
      endInputRef.current?.focus();
    }
  };

  useEffect(() => {
    let isMounted = true;
    apiClient
      .get<any[]>('/admin/departments')
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : (res.data as any)?.items || [];
        setDepartments(list);
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const params = new URLSearchParams();
      params.append('format', 'xlsx');
      if (dateRange) params.append('dateRange', dateRange);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (departmentId && departmentId !== 'all') params.append('departmentId', departmentId);
      if (courseId && courseId !== 'all') params.append('courseId', courseId);

      const headers: Record<string, string> = {};
      try {
        const raw = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const token = parsed?.token || parsed?.accessToken;
          if (token) headers['Authorization'] = `Bearer ${token}`;
          if (parsed?.tenantId) headers['x-tenant-id'] = parsed.tenantId;
        }
      } catch {}

      const response = await fetch(buildFullUrl(`/reports/export/dashboard?${params.toString()}`), {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        throw new Error(`Export failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `dashboard_filtered_data_${new Date().toISOString().slice(0, 10)}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export dashboard Excel data:', err);
      alert('Unable to export Excel report right now. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        flexWrap: 'wrap',
        width: '100%',
        padding: '6px 0',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        {/* FILTERS Label */}
        <span
          style={{
            fontSize: '0.74rem',
            fontWeight: 800,
            color: '#64748B',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          {t('filters', { defaultValue: 'Filters' })}
        </span>

        {/* Date Range: From ... To ... Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '9999px',
            padding: '4px 14px',
            fontSize: '0.8rem',
            boxShadow: 'var(--shadow-sm)',
            userSelect: 'none',
          }}
        >
          <div
            onClick={triggerStartCalendar}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}
            title="Open Start Date Calendar"
          >
            <Calendar size={13} color="var(--primary)" />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>From:</span>
          </div>
          <input
            ref={startInputRef}
            type="date"
            value={startDate}
            onClick={triggerStartCalendar}
            onChange={(e) => setStartDate(e.target.value)}
            style={{
              fontSize: '0.78rem',
              border: 'none',
              background: 'transparent',
              outline: 'none',
              color: 'var(--text-main)',
              cursor: 'pointer',
            }}
            title="Click to open calendar"
          />
          <div
            onClick={triggerEndCalendar}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', cursor: 'pointer' }}
            title="Open End Date Calendar"
          >
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>To:</span>
          </div>
          <input
            ref={endInputRef}
            type="date"
            value={endDate}
            onClick={triggerEndCalendar}
            onChange={(e) => setEndDate(e.target.value)}
            style={{
              fontSize: '0.78rem',
              border: 'none',
              background: 'transparent',
              outline: 'none',
              color: 'var(--text-main)',
              cursor: 'pointer',
            }}
            title="Click to open calendar"
          />
        </div>

        {/* Classification / Department Dropdown Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '9999px',
            padding: '4px 14px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <Building2 size={13} color="var(--primary)" />
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>Classification:</span>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            style={{
              fontSize: '0.78rem',
              border: 'none',
              background: 'transparent',
              outline: 'none',
              color: 'var(--text-main)',
              cursor: 'pointer',
              fontWeight: 500,
            }}
            title="Filter by Department / Classification"
          >
            <option value="all">All Classifications</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.parentId ? `↳ ${d.name}` : d.name}
              </option>
            ))}
          </select>
        </div>

        {/* Course Dropdown Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '9999px',
            padding: '4px 14px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <BookOpen size={13} color="var(--primary)" />
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            style={{
              fontSize: '0.78rem',
              border: 'none',
              background: 'transparent',
              outline: 'none',
              color: 'var(--text-main)',
              cursor: 'pointer',
              fontWeight: 500,
            }}
            title="Filter by Course"
          >
            <option value="all">All Courses ({availableCourses.length})</option>
            {availableCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        {/* Reset Button */}
        {isFiltered && (
          <button
            type="button"
            onClick={resetFilters}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.78rem',
              padding: '5px 12px',
              borderRadius: '9999px',
              background: 'rgba(236, 72, 153, 0.1)',
              border: '1px solid #EC4899',
              color: '#EC4899',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            title="Reset all filters to default"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Export Filtered Data Action Button */}
      <button
        type="button"
        onClick={handleExport}
        disabled={isExporting}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: 'transparent',
          border: 'none',
          color: isExporting ? '#2563EB' : '#64748B',
          fontSize: '0.82rem',
          fontWeight: 600,
          cursor: isExporting ? 'wait' : 'pointer',
          padding: '6px 12px',
          borderRadius: '9999px',
          transition: 'all 0.2s ease',
          opacity: isExporting ? 0.75 : 1,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = '#2563EB';
          e.currentTarget.style.background = 'rgba(37, 99, 235, 0.08)';
        }}
        onMouseLeave={(e) => {
          if (!isExporting) {
            e.currentTarget.style.color = '#64748B';
          }
          e.currentTarget.style.background = 'transparent';
        }}
      >
        <Download size={14} />
        <span>{isExporting ? 'Exporting Excel...' : t('exportFilteredData', { defaultValue: 'Export Filtered Data' })}</span>
      </button>
    </div>
  );
};
