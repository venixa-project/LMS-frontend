import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useHRMS } from '../context/OrganisationContext';
import { useAuthStore } from '../../../lib/store';
import { apiClient, hasBackendAccessToken } from '../../../lib/apiClient';
import {
  sanitizePhoneInput,
  isValidPhone,
  isValidEmail,
  isValidUrl,
  sanitizeUpperCode,
  isValidCinOrRegistration,
  isValidPanOrTaxId,
  isValidGstinOrVat,
  isValidPostalCode,
  isValidTimezone,
} from '../../../lib/validation';
import { HeadquartersSelectorModal } from './HeadquartersSelectorModal';
import {
  Building2,
  MapPin,
  Clock,
  Edit3,
  Save,
  X,
  AlertCircle,
  Upload,
  Trash2,
  Camera,
  Loader2,
  CheckCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const CompanyProfileView: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { currentCompany, updateCompany, branches, showToast } = useHRMS();
  const { user } = useAuthStore();
  const isAdmin = true;

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isHqModalOpen, setIsHqModalOpen] = useState<boolean>(false);

  // Headquarters from branches
  const hqBranch = useMemo(() => branches.find((b) => b.isHeadquarters), [branches]);

  // Clean currency helper
  const cleanCurrency = (val?: string) => {
    if (!val) return 'INR (â‚¹)';
    if (val.includes('INR') || val.includes('Ã£') || val.includes('Ã¢')) return 'INR (â‚¹)';
    return val;
  };

  // Form State
  const [name, setName] = useState<string>(currentCompany.name || '');
  const [tradeName, setTradeName] = useState<string>(currentCompany.tradeName || '');
  const [code, setCode] = useState<string>(currentCompany.code || '');
  const [website, setWebsite] = useState<string>(currentCompany.website || '');
  const [logo, setLogo] = useState<string>(currentCompany.logo || '');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState<boolean>(false);
  const [rollConfig, setRollConfig] = useState({
    batchYear: String(new Date().getFullYear()).slice(-2),
    studentPrefix: 'VENI',
    facultyPrefix: 'VENIF',
  });
  const [savingRollConfig, setSavingRollConfig] = useState(false);

  useEffect(() => {
    if (!hasBackendAccessToken()) return;
    apiClient
      .get<{ batchYear?: string; studentPrefix?: string; facultyPrefix?: string }>('/admin/roll-number-config')
      .then((res) => {
        if (res?.success && res.data) {
          setRollConfig({
            batchYear: String(res.data.batchYear || new Date().getFullYear()).slice(-2),
            studentPrefix: String(res.data.studentPrefix || 'VENI'),
            facultyPrefix: String(res.data.facultyPrefix || 'VENIF'),
          });
        }
      })
      .catch(() => {});
  }, []);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Legal & Tax IDs
  const [cinNumber, setCinNumber] = useState<string>(currentCompany.cinNumber || '');
  const [taxId, setTaxId] = useState<string>(currentCompany.taxId || '');
  const [gstin, setGstin] = useState<string>(currentCompany.gstin || '');
  const [incorporationDate, setIncorporationDate] = useState<string>(
    currentCompany.incorporationDate || '2023-01-15'
  );

  // Registered Address
  const [streetAddress, setStreetAddress] = useState<string>(currentCompany.streetAddress || '');
  const [suite, setSuite] = useState<string>(currentCompany.suite || '');
  const [city, setCity] = useState<string>(currentCompany.city || 'Bengaluru');
  const [state, setState] = useState<string>(currentCompany.state || 'Karnataka');
  const [postalCode, setPostalCode] = useState<string>(currentCompany.postalCode || '560103');
  const [country, setCountry] = useState<string>(currentCompany.country || 'India');

  // Fiscal & Operations
  const [currency, setCurrency] = useState<string>(cleanCurrency(currentCompany.currency));
  const [timezone, setTimezone] = useState<string>(
    currentCompany.timezone || 'Asia/Kolkata (IST, UTC+5:30)'
  );
  const [fiscalYear, setFiscalYear] = useState<string>(
    currentCompany.fiscalYear || 'April 1 - March 31'
  );
  const [workWeek, setWorkWeek] = useState<string>(
    currentCompany.workWeek || 'Monday - Friday (5 Days)'
  );

  // Official Contacts
  const [officialEmail, setOfficialEmail] = useState<string>(currentCompany.officialEmail || '');
  const [phone, setPhone] = useState<string>(currentCompany.phone || '');
  const [hrEmail, setHrEmail] = useState<string>(currentCompany.hrEmail || '');

  // Validation error dictionary
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);

  // Refs for auto-focusing on first invalid field
  const fieldRefs = {
    name: useRef<HTMLInputElement>(null),
    code: useRef<HTMLInputElement>(null),
    officialEmail: useRef<HTMLInputElement>(null),
    cinNumber: useRef<HTMLInputElement>(null),
    taxId: useRef<HTMLInputElement>(null),
    streetAddress: useRef<HTMLInputElement>(null),
    city: useRef<HTMLInputElement>(null),
    state: useRef<HTMLInputElement>(null),
    postalCode: useRef<HTMLInputElement>(null),
    country: useRef<HTMLInputElement>(null),
    currency: useRef<HTMLInputElement>(null),
    timezone: useRef<HTMLInputElement>(null),
  };

  // Sync state with committed company
  useEffect(() => {
    if (!isEditing) {
      setName(currentCompany.name || '');
      setTradeName(currentCompany.tradeName || '');
      setCode(currentCompany.code || '');
      setWebsite(currentCompany.website || '');
      setLogo(currentCompany.logo || '');
      setCinNumber(currentCompany.cinNumber || '');
      setTaxId(currentCompany.taxId || '');
      setGstin(currentCompany.gstin || '');
      setIncorporationDate(currentCompany.incorporationDate || '2023-01-15');
      setStreetAddress(currentCompany.streetAddress || '');
      setSuite(currentCompany.suite || '');
      setCity(currentCompany.city || 'Bengaluru');
      setState(currentCompany.state || 'Karnataka');
      setPostalCode(currentCompany.postalCode || '560103');
      setCountry(currentCompany.country || 'India');
      setCurrency(cleanCurrency(currentCompany.currency));
      setTimezone(currentCompany.timezone || 'Asia/Kolkata (IST, UTC+5:30)');
      setFiscalYear(currentCompany.fiscalYear || 'April 1 - March 31');
      setWorkWeek(currentCompany.workWeek || 'Monday - Friday (5 Days)');
      setOfficialEmail(currentCompany.officialEmail || '');
      setPhone(currentCompany.phone || '');
      setHrEmail(currentCompany.hrEmail || '');
      setLogoError(null);
      setShowRemoveConfirm(false);
      setErrors({});
      setSaveErrorMessage(null);
    }
  }, [currentCompany, isEditing]);

  const clearFieldError = (fieldName: string) => {
    if (errors[fieldName]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[fieldName];
        return next;
      });
    }
    if (saveErrorMessage) setSaveErrorMessage(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLogoError(null);
    setShowRemoveConfirm(false);

    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    const mime = file.type.toLowerCase();

    if (ext !== '.png' || (mime && mime !== 'image/png')) {
      setLogoError('Please upload a PNG image (.png) only.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const MAX_FILE_SIZE = 2 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      setLogoError('Image size exceeds 2 MB limit.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setLogo(dataUrl);
        showToast('Logo updated. Click "Save Changes" to commit.', 'info');
      }
    };
    reader.onerror = () => {
      setLogoError('Failed to read file. Please try again.');
    };
    reader.readAsDataURL(file);

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCancel = () => {
    setIsEditing(false);
    setShowRemoveConfirm(false);
    setLogoError(null);
    setErrors({});
    setSaveErrorMessage(null);

    setName(currentCompany.name || '');
    setTradeName(currentCompany.tradeName || '');
    setCode(currentCompany.code || '');
    setWebsite(currentCompany.website || '');
    setLogo(currentCompany.logo || '');
    setCinNumber(currentCompany.cinNumber || '');
    setTaxId(currentCompany.taxId || '');
    setGstin(currentCompany.gstin || '');
    setIncorporationDate(currentCompany.incorporationDate || '2023-01-15');
    setStreetAddress(currentCompany.streetAddress || '');
    setSuite(currentCompany.suite || '');
    setCity(currentCompany.city || 'Bengaluru');
    setState(currentCompany.state || 'Karnataka');
    setPostalCode(currentCompany.postalCode || '560103');
    setCountry(currentCompany.country || 'India');
    setCurrency(cleanCurrency(currentCompany.currency));
    setTimezone(currentCompany.timezone || 'Asia/Kolkata (IST, UTC+5:30)');
    setFiscalYear(currentCompany.fiscalYear || 'April 1 - March 31');
    setWorkWeek(currentCompany.workWeek || 'Monday - Friday (5 Days)');
    setOfficialEmail(currentCompany.officialEmail || '');
    setPhone(currentCompany.phone || '');
    setHrEmail(currentCompany.hrEmail || '');
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!name.trim()) newErrors.name = 'Legal Entity Name is required';
    if (phone.trim() && !isValidPhone(phone)) {
      newErrors.phone = 'Enter a valid mobile number (7-15 digits, no letters)';
    }
    if (!officialEmail.trim()) {
      newErrors.officialEmail = 'Official Corporate Email is required';
    } else if (!isValidEmail(officialEmail)) {
      newErrors.officialEmail = 'Enter a valid email address (e.g. contact@company.com)';
    }
    if (hrEmail.trim() && !isValidEmail(hrEmail)) {
      newErrors.hrEmail = 'Enter a valid email address (e.g. hr@company.com)';
    }
    if (website.trim() && !isValidUrl(website)) {
      newErrors.website = 'Enter a valid URL starting with http:// or https://';
    }
    if (cinNumber.trim() && !isValidCinOrRegistration(cinNumber)) {
      newErrors.cinNumber = 'Enter a valid Registration No. (e.g. U72200KA2023PTC123456)';
    }
    if (taxId.trim() && !isValidPanOrTaxId(taxId)) {
      newErrors.taxId = 'Enter a valid PAN / Tax ID (e.g. AABCV1234F)';
    }
    if (gstin.trim() && !isValidGstinOrVat(gstin)) {
      newErrors.gstin = 'Enter a valid GSTIN (e.g. 29AABCV1234F1Z5)';
    }
    if (!streetAddress.trim()) newErrors.streetAddress = 'Street Address is required';
    if (!suite.trim()) newErrors.suite = 'Suite / Floor / Unit is required';
    if (!city.trim()) newErrors.city = 'City is required';
    if (!state.trim()) newErrors.state = 'State / Region is required';
    if (!postalCode.trim()) {
      newErrors.postalCode = 'Postal Code is required';
    } else if (!isValidPostalCode(postalCode)) {
      newErrors.postalCode = 'Enter a valid postal / PIN code (e.g. 560103)';
    }
    if (!country.trim()) newErrors.country = 'Country is required';
    if (timezone.trim() && !isValidTimezone(timezone)) {
      newErrors.timezone = 'Enter a valid timezone without extra spaces (e.g. Asia/Kolkata)';
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      // Focus first erroneous field
      const firstKey = Object.keys(newErrors)[0] as keyof typeof fieldRefs;
      if (fieldRefs[firstKey]?.current) {
        fieldRefs[firstKey].current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        fieldRefs[firstKey].current?.focus();
      }
      setSaveErrorMessage('Please correct the highlighted field(s) below.');
      return false;
    }

    setSaveErrorMessage(null);
    return true;
  };

  const handleSave = async () => {
    if (!validate()) {
      return;
    }

    setIsSaving(true);
    setSaveErrorMessage(null);

    try {
      await updateCompany({
        name: name.trim(),
        tradeName: tradeName.trim(),
        code: code.trim(),
        website: website.trim(),
        logo,
        cinNumber: cinNumber.trim(),
        taxId: taxId.trim(),
        gstin: gstin.trim(),
        incorporationDate,
        streetAddress: streetAddress.trim(),
        suite: suite.trim(),
        city: city.trim(),
        state: state.trim(),
        postalCode: postalCode.trim(),
        country: country.trim(),
        currency: currency.trim(),
        timezone: timezone.trim(),
        fiscalYear: fiscalYear.trim(),
        workWeek: workWeek.trim(),
        officialEmail: officialEmail.trim(),
        phone: phone.trim(),
        hrEmail: hrEmail.trim(),
      });

      setIsEditing(false);
      setShowRemoveConfirm(false);
      setLogoError(null);
      setErrors({});
      setSaveErrorMessage(null);
      showToast('Organization Profile updated successfully!', 'success');
    } catch (err: any) {
      console.error('Failed to update company:', err);
      const msg = err.message || 'Failed to save changes. Please check server connection.';
      setSaveErrorMessage(msg);
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Reusable input component helper
  const renderField = (
    label: string,
    value: string,
    onChange: (val: string) => void,
    fieldKey: keyof typeof fieldRefs | string,
    options?: {
      required?: boolean;
      type?: string;
      placeholder?: string;
      ref?: React.RefObject<HTMLInputElement | null>;
      span?: number;
      customStyle?: React.CSSProperties;
    }
  ) => {
    const fieldError = errors[fieldKey];
    const isRequired = !!options?.required;

    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          gridColumn: options?.span ? `span ${options.span}` : undefined,
        }}
      >
        <label
          style={{
            fontSize: '0.8rem',
            fontWeight: 600,
            color: fieldError ? 'var(--danger, #ef4444)' : 'var(--text-secondary, #94a3b8)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            transition: 'color 0.15s ease',
          }}
        >
          {label}
          {isRequired && <span style={{ color: 'var(--danger, #ef4444)' }}>*</span>}
        </label>

        <input
          ref={options?.ref as any}
          type={options?.type || 'text'}
          readOnly={!isEditing}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            clearFieldError(fieldKey);
          }}
          placeholder={options?.placeholder || ''}
          style={{
            width: '100%',
            height: '42px',
            boxSizing: 'border-box',
            borderRadius: '8px',
            border: fieldError
              ? '1.5px solid var(--danger, #ef4444)'
              : isEditing
              ? '1px solid var(--border-light)'
              : '1px solid var(--border-subtle)',
            background: fieldError
              ? 'rgba(239, 68, 68, 0.08)'
              : isEditing
              ? 'var(--bg-input)'
              : 'var(--bg-card-subtle)',
            boxShadow: fieldError
              ? '0 0 0 3px rgba(239, 68, 68, 0.2)'
              : isEditing
              ? 'var(--shadow-sm)'
              : 'none',
            color: 'var(--text-main)',
            fontSize: '0.875rem',
            padding: '0 14px',
            outline: 'none',
            transition: 'all 0.15s ease',
            cursor: isEditing ? 'text' : 'default',
            ...options?.customStyle,
          }}
        />

        {fieldError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              color: '#ef4444',
              fontSize: '0.75rem',
              fontWeight: 500,
              marginTop: '2px',
            }}
          >
            <AlertCircle size={13} style={{ flexShrink: 0 }} />
            <span>{fieldError}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Global Validation Error Banner */}
      {saveErrorMessage && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '10px',
            padding: '12px 18px',
            color: '#fca5a5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 4px 12px rgba(239, 68, 68, 0.15)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.875rem', fontWeight: 600 }}>
            <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
            <span>{saveErrorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveErrorMessage(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#fca5a5',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Single Clean Unified Box (Matching Reference Image 3) */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-md)',
          padding: '28px 32px',
          display: 'flex',
          flexDirection: 'column',
          gap: '26px',
        }}
      >
        {/* Top Header Bar: Clean Title & Action Buttons */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
            paddingBottom: '6px',
          }}
        >
          {/* Header Left: Icon + Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: 'rgba(99, 102, 241, 0.15)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8',
                flexShrink: 0,
              }}
            >
              <Building2 size={24} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2
                  style={{
                    fontSize: '1.3rem',
                    fontWeight: 700,
                    color: 'var(--text-main)',
                    margin: 0,
                    letterSpacing: '-0.01em',
                  }}
                >
                  {_ts('company_details_dc9227')}
                </h2>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    background: 'rgba(16, 185, 129, 0.12)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                  }}
                >
                  {_ts('active_entity_5c793b')}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: 'var(--bg-card-subtle)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {currentCompany.plan || 'Enterprise'} {_ts('plan_0b6cbd')}
                </span>
              </div>
            </div>
          </div>

          {/* Header Right: Edit / Save / Cancel */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isSaving}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card-subtle)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <X size={15} /> {_ts('cancel_ea4788')}
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                    color: '#ffffff',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
                    transition: 'all 0.15s ease',
                    opacity: isSaving ? 0.75 : 1,
                  }}
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Save size={15} /> {_ts('save_changes_f5d604')}
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 24px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                  color: '#ffffff',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
                  transition: 'all 0.15s ease',
                }}
              >
                <Edit3 size={15} /> {_ts('edit_profile_1860fb')}
              </button>
            )}
          </div>
        </div>

        {/* Section 1: Core Profile (Circular Avatar on Left + Clean 3-Column Grid on Right) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '32px',
            flexWrap: 'wrap',
          }}
        >
          {/* Left Column: Clean Circular Profile / Logo Avatar */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px',
              minWidth: '120px',
            }}
          >
            <span
              style={{
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                textAlign: 'center',
              }}
            >
              {_ts('profile_cce99c')}
            </span>

            {/* Circular Avatar */}
            <div
              style={{
                width: '110px',
                height: '110px',
                borderRadius: '50%',
                border: (isEditing ? logo : currentCompany.logo)
                  ? '2px solid rgba(99, 102, 241, 0.5)'
                  : '2px dashed var(--border-light)',
                background: 'var(--bg-card-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                position: 'relative',
                boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)',
                padding: (isEditing ? logo : currentCompany.logo) ? '6px' : '0',
              }}
            >
              {(isEditing ? logo : currentCompany.logo) ? (
                <img
                  src={isEditing ? logo : currentCompany.logo}
                  alt={name || 'Organization Logo'}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    display: 'block',
                    borderRadius: '50%',
                  }}
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <div style={{ textAlign: 'center', color: '#64748b' }}>
                  <Building2 size={36} style={{ margin: '0 auto', opacity: 0.6 }} />
                </div>
              )}

              {/* Edit Mode Camera Icon Overlay */}
              {isEditing && (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  title={_ts('click_to_change_logo_861868')}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(15, 23, 42, 0.7)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    opacity: 0.85,
                    transition: 'opacity 0.2s',
                  }}
                >
                  <Camera size={20} color="#ffffff" />
                  <span style={{ fontSize: '0.65rem', color: '#ffffff', marginTop: '2px', fontWeight: 600 }}>
                    {logo ? _ts('change_f4ec5f') : _ts('upload_914124')}
                  </span>
                </div>
              )}
            </div>

            {/* Hidden File Input */}
            <input
              type="file"
              ref={fileInputRef}
              accept="image/png,.png"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />

            {/* Edit Mode Avatar Buttons */}
            {isEditing && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '100%' }}>
                <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: '1px solid rgba(99, 102, 241, 0.4)',
                      background: 'rgba(99, 102, 241, 0.1)',
                      color: '#818cf8',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={12} /> {logo ? _ts('change_f4ec5f') : _ts('upload_914124')}
                  </button>

                  {logo && (
                    <button
                      type="button"
                      onClick={() => setShowRemoveConfirm(true)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: '#f87171',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={12} /> {_ts('remove_1063e3')}
                    </button>
                  )}
                </div>

                {showRemoveConfirm && (
                  <div
                    style={{
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      borderRadius: '6px',
                      padding: '6px 8px',
                      fontSize: '0.7rem',
                      color: '#fca5a5',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <span>{_ts('remove_logo_bac315')}</span>
                    <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setLogo('');
                          setShowRemoveConfirm(false);
                          showToast('Logo removed preview.', 'info');
                        }}
                        style={{
                          background: '#ef4444',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '4px',
                          padding: '2px 8px',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {_ts('yes_93cba0')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowRemoveConfirm(false)}
                        style={{
                          background: 'var(--bg-card-subtle)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '4px',
                          padding: '2px 8px',
                          fontSize: '0.68rem',
                          cursor: 'pointer',
                        }}
                      >
                        {_ts('cancel_ea4788')}
                      </button>
                    </div>
                  </div>
                )}

                {logoError && (
                  <span style={{ fontSize: '0.7rem', color: '#f87171', textAlign: 'center' }}>
                    {logoError}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Clean 3-Column Inputs Grid */}
          <div
            style={{
              flex: 1,
              minWidth: '320px',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '16px 20px',
            }}
          >
            {/* Row 1 */}
            {renderField('Legal Entity Name', name, setName, 'name', {
              required: true,
              placeholder: _ts('venilearn_academic_institution_l_2f3e45'),
              ref: fieldRefs.name,
            })}

            {renderField('Trade Name', tradeName, setTradeName, 'tradeName', {
              placeholder: 'VeniLearn LMS',
            })}

            {renderField('Mobile Number', phone, (v) => setPhone(sanitizePhoneInput(v)), 'phone', {
              type: 'tel',
              placeholder: '+91 9999999999',
            })}

            {/* Row 2 */}
            {renderField('Official Corporate Email', officialEmail, setOfficialEmail, 'officialEmail', {
              required: true,
              type: 'email',
              placeholder: _ts('contact_company_com_2d69fd'),
              ref: fieldRefs.officialEmail,
            })}

            {renderField('Date of Incorporation', incorporationDate, setIncorporationDate, 'incorporationDate', {
              type: 'date',
            })}

            {renderField('Organization Code', code, (v) => setCode(sanitizeUpperCode(v, true)), 'code', {
              placeholder: '001',
              ref: fieldRefs.code,
              customStyle: { fontWeight: 700, color: '#818cf8' },
            })}

            {/* Row 3 */}
            {renderField('Corporate Website URL', website, setWebsite, 'website', {
              type: 'url',
              placeholder: 'https://www.company.com',
            })}

            {renderField('People & HR Grievance Email', hrEmail, setHrEmail, 'hrEmail', {
              type: 'email',
              placeholder: _ts('hr_company_com_9fef30'),
            })}

            {renderField('Corporate Timezone', timezone, setTimezone, 'timezone', {
              placeholder: _ts('asia_kolkata_ist_utc_5_30_dad011'),
              ref: fieldRefs.timezone,
            })}

            {/* Row 4 */}
            {renderField('Registration No.', cinNumber, (v) => setCinNumber(sanitizeUpperCode(v, true)), 'cinNumber', {
              placeholder: _ts('e_g_u72200ka2023ptc123456_2c7219'),
              ref: fieldRefs.cinNumber,
            })}

            {renderField('PAN / Tax ID', taxId, (v) => setTaxId(sanitizeUpperCode(v, true)), 'taxId', {
              placeholder: _ts('e_g_aabcv1234f_8e4d12'),
              ref: fieldRefs.taxId,
            })}

            {renderField('GSTIN', gstin, (v) => setGstin(sanitizeUpperCode(v, true)), 'gstin', {
              placeholder: _ts('e_g_29aabcv1234f1z5_8b117d'),
            })}
          </div>
        </div>

        {/* Section Divider */}
        <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />

        {/* Section 2: Registered Office Address */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(99, 102, 241, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8',
              }}
            >
              <MapPin size={17} />
            </div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
              {_ts('registered_office_address_6e9f52')}
            </h3>
          </div>

          {/* Address Grid: 3 Columns */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '16px 20px',
            }}
          >
            {renderField('Street Address', streetAddress, setStreetAddress, 'streetAddress', {
              required: true,
              placeholder: _ts('samatha_nagar_3rd_line_ongole_999f4d'),
              span: 2,
              ref: fieldRefs.streetAddress,
            })}

            {renderField('Suite / Floor / Unit', suite, setSuite, 'suite', {
              required: true,
              placeholder: _ts('e_g_suite_402_level_4_1292e5'),
            })}

            {renderField('City', city, setCity, 'city', {
              required: true,
              placeholder: _ts('bengaluru_9db26d'),
              ref: fieldRefs.city,
            })}

            {renderField('State / Region', state, setState, 'state', {
              required: true,
              placeholder: _ts('karnataka_185a5e'),
              ref: fieldRefs.state,
            })}

            {renderField('Postal Code', postalCode, setPostalCode, 'postalCode', {
              required: true,
              placeholder: '560103',
              ref: fieldRefs.postalCode,
            })}

            {renderField('Country', country, setCountry, 'country', {
              required: true,
              placeholder: _ts('india_7d31e0'),
              ref: fieldRefs.country,
            })}
          </div>
        </div>

        {/* Section Divider */}
        <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />

        {/* Section 3: Fiscal, Operational & Headquarters Settings */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'rgba(99, 102, 241, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#818cf8',
                }}
              >
                <Clock size={17} />
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                {_ts('fiscal_operational_headquarters__d9e185')}
              </h3>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsHqModalOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: '8px',
                  border: '1px solid rgba(217, 119, 6, 0.35)',
                  background: 'rgba(217, 119, 6, 0.12)',
                  color: '#fbbf24',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Building2 size={13} color="#fbbf24" />
                {hqBranch ? _ts('change_headquarters_9a7584') : _ts('designate_headquarters_7e5755')}
              </button>
            )}
          </div>

          {/* Operational Grid: 3 Columns */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '16px 20px',
            }}
          >
            {renderField('Base Currency', currency, setCurrency, 'currency', {
              placeholder: _ts('inr_b89015'),
              ref: fieldRefs.currency,
              customStyle: { fontWeight: 700, color: '#818cf8' },
            })}

            {renderField('Financial Year Cycle', fiscalYear, setFiscalYear, 'fiscalYear', {
              placeholder: _ts('april_1_march_31_8a57e3'),
            })}

            {renderField('Standard Operating Work Week', workWeek, setWorkWeek, 'workWeek', {
              placeholder: _ts('monday_friday_5_days_e2bbd7'),
            })}

            {/* Operating Headquarters Display */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: 'span 2' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                {_ts('operating_headquarters_c2b7bc')}
              </label>
              <div
                style={{
                  height: '42px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card-subtle)',
                  padding: '0 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                {hqBranch ? (
                  <>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-main)', fontWeight: 600 }}>
                      {hqBranch.name} ({hqBranch.city}, {hqBranch.country})
                    </span>
                    <span
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: 'rgba(217, 119, 6, 0.15)',
                        color: '#fbbf24',
                        border: '1px solid rgba(217, 119, 6, 0.3)',
                      }}
                    >
                      {_ts('hq_8fe49a')}
                    </span>
                  </>
                ) : (
                  <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                    {_ts('no_headquarters_designated_2768af')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {isAdmin && (
            <div
              style={{
                marginTop: '12px',
                padding: '16px',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-card-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>
                    Roll Number Series Configuration
                  </strong>
                  <div className="text-muted text-xs">
                    Preview: Student <code>{rollConfig.studentPrefix}{rollConfig.batchYear}0001</code> • Faculty{' '}
                    <code>{rollConfig.facultyPrefix}{rollConfig.batchYear}0001</code> (Fixed once allocated)
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingRollConfig}
                  onClick={async () => {
                    setSavingRollConfig(true);
                    try {
                      const res = await apiClient.put('/admin/roll-number-config', rollConfig);
                      if (res?.success) {
                        showToast('Roll number batch & prefix configuration saved!', 'success');
                      } else {
                        showToast(res?.message || 'Failed to save roll number config.', 'error');
                      }
                    } catch (e: any) {
                      showToast(e?.message || 'Failed to save roll number config.', 'error');
                    } finally {
                      setSavingRollConfig(false);
                    }
                  }}
                  className="btn btn-primary btn-sm"
                >
                  {savingRollConfig ? 'Saving...' : 'Save Roll Number Config'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Batch Year (e.g. 26 / 27)</label>
                  <input
                    type="text"
                    className="form-input"
                    maxLength={2}
                    value={rollConfig.batchYear}
                    onChange={(e) =>
                      setRollConfig((p) => ({ ...p, batchYear: e.target.value.replace(/[^0-9]/g, '').slice(0, 2) }))
                    }
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Student Prefix</label>
                  <input
                    type="text"
                    className="form-input"
                    maxLength={12}
                    value={rollConfig.studentPrefix}
                    onChange={(e) =>
                      setRollConfig((p) => ({
                        ...p,
                        studentPrefix: e.target.value.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase(),
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Faculty Prefix</label>
                  <input
                    type="text"
                    className="form-input"
                    maxLength={12}
                    value={rollConfig.facultyPrefix}
                    onChange={(e) =>
                      setRollConfig((p) => ({
                        ...p,
                        facultyPrefix: e.target.value.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase(),
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          )}

      {/* Headquarters Selection Modal */}
      <HeadquartersSelectorModal
        isOpen={isHqModalOpen}
        onClose={() => setIsHqModalOpen(false)}
      />
    </div>
  );
};
