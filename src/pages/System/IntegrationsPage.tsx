import React, { useState } from 'react';

import { Integration } from '../../types';
import {
  Plug, CheckCircle2, AlertCircle, RefreshCw, KeyRound,
  Shield, ExternalLink, Code2, Copy, Eye, EyeOff, Plus, X
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const IntegrationsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [activeTab, setActiveTab] = useState<'catalog' | 'webhooks' | 'apikeys'>('catalog');
  const [testingId, setTestingId] = useState<string | null>(null);

  // Webhook state
  const [webhookUrl, setWebhookUrl] = useState('https://enterprise.company.com/webhooks/lms-events');
  const [secretMasked, setSecretMasked] = useState(true);

  const handleTestConnection = (id: string) => {
    setTestingId(id);
    setTimeout(() => {
      setTestingId(null);
      alert('Simulated Ping Success: Integration endpoint verified healthy with latency 42ms.');
    }, 1200);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>{_ts('integrations_webhooks_apis_9dac6f')}</h1>
          <p className="text-secondary text-sm">{_ts('connect_enterprise_identity_prov_75e4b3')}</p>
        </div>

        <div style={{
          background: 'rgba(99, 102, 241, 0.15)',
          border: '1px solid rgba(99, 102, 241, 0.3)',
          color: 'var(--primary)',
          padding: '6px 14px',
          borderRadius: 'var(--radius-md)',
          fontSize: '0.8rem',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontWeight: 600
        }}>
          <Plug size={14} />
          <span>{_ts('integration_sandbox_mode_all_api_971aea')}</span>
        </div>
      </div>

      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === 'catalog' ? 'active' : ''}`}
          onClick={() => setActiveTab('catalog')}
        >
          <Plug size={16} />
          {_ts('integration_directory_551b75')}{integrations.length})
        </button>
        <button
          className={`tab-btn ${activeTab === 'webhooks' ? 'active' : ''}`}
          onClick={() => setActiveTab('webhooks')}
        >
          <Code2 size={16} />
          {_ts('outbound_webhooks_1fde2e')}
        </button>
        <button
          className={`tab-btn ${activeTab === 'apikeys' ? 'active' : ''}`}
          onClick={() => setActiveTab('apikeys')}
        >
          <KeyRound size={16} />
          {_ts('api_keys_access_tokens_4d489a')}
        </button>
      </div>

      {activeTab === 'catalog' && (
        <div className="grid-2">
          {integrations.map((item) => (
            <div
              key={item.id}
              className="card"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
                    {item.type}
                  </span>
                  <span className={`badge badge-${item.status === 'healthy' || item.status === 'configured' ? 'active' : 'draft'}`}>
                    {item.status.replace('_', ' ')}
                  </span>
                </div>

                <h3 style={{ fontSize: '1.2rem', marginBottom: '6px' }}>{item.name}</h3>
                <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                  {item.description}
                </p>

                <div style={{
                  background: 'var(--bg-input)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.8rem',
                  marginBottom: '16px'
                }}>
                  <div>
                    <span className="text-muted text-xs">{_ts('environment_06956d')}</span>
                    <div style={{ fontWeight: 600 }}>{_ts('production_756d97')}</div>
                  </div>
                  <div>
                    <span className="text-muted text-xs">{_ts('last_ping_check_1701aa')}</span>
                    <div style={{ fontWeight: 600 }}>
                      {item.lastSync ? new Date(item.lastSync).toLocaleDateString() : _ts('never_6e7b34')}
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  disabled={testingId === item.id}
                  onClick={() => handleTestConnection(item.id)}
                >
                  <RefreshCw size={13} className={testingId === item.id ? 'spin' : ''} />
                  {testingId === item.id ? 'Testing...' : _ts('test_connection_49ab5a')}
                </button>

                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => alert(`Configuring credential scopes for ${item.name}`)}
                >
                  {_ts('configure_f1206f')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'webhooks' && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('subscribed_event_webhooks_643eb0')}</h3>
              <p className="text-secondary text-sm">{_ts('dispatches_hmac_sha_256_signed_e_3863b0')}</p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => alert("Add webhook endpoint dialog")}>
              <Plus size={14} /> {_ts('add_endpoint_254fca')}
            </button>
          </div>

          <div style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '16px',
            marginBottom: '16px'
          }}>
            <div className="form-group">
              <label className="form-label">{_ts('endpoint_url_714291')}</label>
              <input
                type="text"
                className="form-input"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">{_ts('webhook_signing_secret_e24f36')}</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={secretMasked ? 'password' : 'text'}
                  disabled
                  className="form-input"
                  value="whsec_9f82b7c4a10e8d3170a45b6f"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
                />
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSecretMasked(!secretMasked)}
                >
                  {secretMasked ? <Eye size={14} /> : <EyeOff size={14} />}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => alert("Copied signing secret to clipboard")}
                >
                  <Copy size={14} />
                </button>
              </div>
            </div>

            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {_ts('subscribed_events_ec3b85')} <code>course.completed</code>, <code>assessment.submitted</code>, <code>user.enrolled</code>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'apikeys' && (
        <div className="card">
          <h3 style={{ fontSize: '1.1rem', marginBottom: '8px' }}>{_ts('service_account_api_keys_49ee67')}</h3>
          <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
            {_ts('use_bearer_tokens_to_access_head_f999c1')}
          </p>

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('key_name_d1be9e')}</th>
                  <th>{_ts('prefix_identifier_599509')}</th>
                  <th>{_ts('scope_5d113f')}</th>
                  <th>{_ts('created_0eceeb')}</th>
                  <th>{_ts('action_004bf6')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{_ts('hris_synchronization_worker_47a985')}</td>
                  <td><code>lms_live_48f9...</code></td>
                  <td><span className="badge badge-primary">{_ts('read_users_write_enrollments_6045c4')}</span></td>
                  <td className="text-muted text-xs">2026-08-10</td>
                  <td>
                    <button className="btn btn-secondary btn-sm" onClick={() => alert("Rotated key secret.")}>
                      {_ts('rotate_key_794c52')}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
