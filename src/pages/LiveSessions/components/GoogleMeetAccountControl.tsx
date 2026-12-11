import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Link2, Unlink } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { apiClient } from '../../../lib/apiClient';
import { GoogleMeetIcon } from '../../../components/GoogleMeet';

interface GoogleAccountStatus {
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
}

export const GoogleMeetAccountControl: React.FC = () => {
  const location = useLocation();
  const [status, setStatus] = useState<GoogleAccountStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.get<GoogleAccountStatus>('/live-sessions/google/status', undefined, 0);
      setStatus(response.data);
    } catch (requestError: any) {
      setError(requestError?.message || 'Google account status could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const callbackStatus = new URLSearchParams(location.search).get('googleMeet');
    if (callbackStatus === 'connected') {
      setNotice('Google account connected. New sessions will be hosted by this account.');
    } else if (callbackStatus === 'error') {
      setError('Google account connection was not completed. Try again or contact your administrator.');
    }
  }, [loadStatus, location.search]);

  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await apiClient.post<{ authorizationUrl: string }>('/live-sessions/google/connect');
      if (!response.data?.authorizationUrl) {
        throw new Error('The Google authorization URL was not returned by the server.');
      }
      window.location.assign(response.data.authorizationUrl);
    } catch (requestError: any) {
      setError(requestError?.message || 'Could not start Google account connection.');
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      await apiClient.post('/live-sessions/google/disconnect');
      setStatus((current) => current ? { ...current, connected: false, accountEmail: null } : current);
      setNotice('Google account disconnected.');
    } catch (requestError: any) {
      setError(requestError?.message || 'Could not disconnect the Google account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        padding: '14px 18px',
        borderRadius: '10px',
        border: `1px solid ${status?.connected ? 'rgba(0, 172, 71, 0.35)' : 'var(--border-subtle)'}`,
        background: status?.connected ? 'rgba(0, 172, 71, 0.06)' : 'var(--bg-card)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
        <GoogleMeetIcon size={22} />
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontWeight: 800 }}>
            <span>Google Meet hosting account</span>
            {status?.connected && (
              <span className="badge badge-published" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                Connected
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
            {loading
              ? 'Checking Google account connection...'
              : status?.connected
              ? `${status.accountEmail || 'Google account'} will host each new session in its own room.`
              : 'Connect your Google account to create a unique, creator-hosted room for every new session.'}
          </div>
          {error && (
            <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.76rem', marginTop: '5px', display: 'flex', gap: '5px', alignItems: 'center' }}>
              <AlertCircle size={13} /> {error}
            </div>
          )}
          {notice && !error && (
            <div role="status" style={{ color: 'var(--success)', fontSize: '0.76rem', marginTop: '5px', display: 'flex', gap: '5px', alignItems: 'center' }}>
              <CheckCircle2 size={13} /> {notice}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {!loading && status?.connected ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={disconnect} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
            Disconnect
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={connect}
            disabled={loading || busy || !status?.configured}
            title={!status?.configured ? 'Google OAuth must be configured by the system administrator.' : undefined}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
            Connect Google
          </button>
        )}
      </div>
      {!loading && status && !status.configured && (
        <div style={{ width: '100%', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
          Google OAuth is not configured on the server yet. Ask your system administrator to complete the setup.
        </div>
      )}
    </div>
  );
};
