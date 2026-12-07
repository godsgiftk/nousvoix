import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Lock,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AdminSystemMetrics,
  Book,
  CreatorEarning,
  PlatformSystemSettings,
  TokenVoucher,
  UserProfile,
} from '../types/platform';
import {
  adminCancelVoucher,
  adminDeleteBookRecord,
  adminLoadAllBooks,
  adminLoadAllEarnings,
  adminLoadAllUsers,
  adminLoadAllVouchers,
  adminMarkEarningClaimed,
  adminUpdateBookRecord,
  adminUpdateUserWalletOrRole,
} from '../lib/storeService';

interface AdminDashboardViewProps {
  firebaseUser: User | null;
  onRequireGoogleAdmin: () => void;
  onSystemConfigUpdated: (settings: PlatformSystemSettings) => void;
  onCatalogUpdated: () => Promise<void>;
}

type AdminSection = 'overview' | 'books' | 'users' | 'economy' | 'settings';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  firebaseUser,
  onRequireGoogleAdmin,
  onSystemConfigUpdated,
  onCatalogUpdated,
}) => {
  // Admin Bearer session stored strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<string>('');
  const [statusLoading, setStatusLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [envManaged, setEnvManaged] = useState(false);

  // Login / setup form state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Monitoring & Firestore admin state
  const [section, setSection] = useState<AdminSection>('overview');
  const [metrics, setMetrics] = useState<AdminSystemMetrics | null>(null);
  const [settingsForm, setSettingsForm] = useState<PlatformSystemSettings | null>(null);
  const [booksList, setBooksList] = useState<Book[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [earningsList, setEarningsList] = useState<CreatorEarning[]>([]);
  const [vouchersList, setVouchersList] = useState<TokenVoucher[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline edits
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function checkAdminStatus() {
      setStatusLoading(true);
      try {
        const res = await fetch('/api/admin/status');
        const data = await res.json();
        if (!cancelled) {
          setSetupRequired(Boolean(data.setupRequired));
          setEnvManaged(Boolean(data.envManaged));
        }
      } catch {
        if (!cancelled) {
          setAuthError('Unable to reach server admin status endpoint.');
        }
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    }
    void checkAdminStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  async function loadDashboardData(token: string) {
    setLoadingData(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/system-metrics', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAuthError('Admin session expired. Please sign in again.');
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load server metrics.');
      setMetrics(data as AdminSystemMetrics);
      setSettingsForm((data as AdminSystemMetrics).platformSettings);

      if (firebaseUser) {
        try {
          const [b, u, e, v] = await Promise.all([
            adminLoadAllBooks(),
            adminLoadAllUsers(),
            adminLoadAllEarnings(),
            adminLoadAllVouchers(),
          ]);
          setBooksList(b);
          setUsersList(u);
          setEarningsList(e);
          setVouchersList(v);
        } catch (fsErr) {
          setErrorMsg(
            fsErr instanceof Error
              ? fsErr.message
              : 'Live Firestore monitoring requires signing in with the authorized admin Google account.'
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to refresh monitoring data.');
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    if (adminToken) {
      void loadDashboardData(adminToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken, firebaseUser?.uid]);

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Admin credential setup failed.');
      setAdminToken(data.token);
      setAdminUser(data.username);
      setSetupRequired(false);
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid credentials.');
      setAdminToken(data.token);
      setAdminUser(data.username);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveSystemSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken || !settingsForm) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/system-settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(settingsForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save system settings.');
      setSettingsForm(data.platformSettings);
      onSystemConfigUpdated(data.platformSettings);
      setFeedback('System settings updated cleanly.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update settings.');
    }
  }

  async function handleSaveBookEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBook) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      await adminUpdateBookRecord(editingBook.bookId, {
        title: editingBook.title,
        synopsis: editingBook.synopsis,
        readTokenCost: Number(editingBook.readTokenCost),
        audioTokenCost: Number(editingBook.audioTokenCost),
        safetyCleared: editingBook.safetyCleared,
        status: editingBook.status,
      });
      setEditingBook(null);
      if (adminToken) await loadDashboardData(adminToken);
      await onCatalogUpdated();
      setFeedback('Edition updated in Firestore.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update edition.');
    }
  }

  async function handleDeleteBook(bookId: string) {
    setErrorMsg(null);
    setFeedback(null);
    try {
      await adminDeleteBookRecord(bookId);
      if (adminToken) await loadDashboardData(adminToken);
      await onCatalogUpdated();
      setFeedback('Edition deleted from Firestore.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete edition.');
    }
  }

  async function handleSaveUserEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      await adminUpdateUserWalletOrRole(editingUser.uid, {
        role: editingUser.role,
        tokenBalance: Number(editingUser.tokenBalance),
      });
      setEditingUser(null);
      if (adminToken) await loadDashboardData(adminToken);
      setFeedback(`Updated wallet and role for ${editingUser.displayName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update user account.');
    }
  }

  // Gate view before admin authentication
  if (!adminToken) {
    return (
      <div className="max-w-lg mx-auto px-6 py-16">
        <div className="bg-white border border-[#E2DACB] p-8 space-y-6">
          <div className="space-y-2 border-b border-[#E2DACB] pb-4">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#92400E] font-medium">
              <Lock className="w-3.5 h-3.5" />
              Restricted Administration
            </div>
            <h1 className="font-display text-2xl font-medium text-[#1C1917]">
              {setupRequired ? 'Initialize Admin Credentials' : 'Admin System Sign-In'}
            </h1>
            <p className="text-xs text-[#575049] leading-relaxed">
              {setupRequired
                ? 'Set the administrator username and password for this preview server. For production deployments, configure ADMIN_USERNAME and ADMIN_PASSWORD in Settings > Secrets.'
                : 'Enter your administrator username and password to open system monitoring and modification controls.'}
            </p>
          </div>

          {statusLoading ? (
            <p className="text-xs text-[#575049]">Checking admin configuration...</p>
          ) : setupRequired ? (
            <form onSubmit={(e) => void handleAdminSetup(e)} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#575049]">Admin Username</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={64}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter admin username"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#575049]">Admin Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#575049]">
                  Confirm Admin Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] rounded-md"
                />
              </div>
              {authError && (
                <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] p-2.5">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full px-4 py-2.5 text-xs font-medium bg-[#14532D] text-white rounded-md hover:bg-[#0F3F22] disabled:opacity-60 cursor-pointer"
              >
                {authBusy ? 'Initializing...' : 'Claim & Open Admin Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleAdminLogin(e)} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#575049]">Admin Username</label>
                <input
                  type="text"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] rounded-md"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#575049]">Admin Password</label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#FBF9F5] border border-[#D6CEBE] rounded-md"
                />
              </div>
              {authError && (
                <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] p-2.5">
                  {authError}
                </p>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full px-4 py-2.5 text-xs font-medium bg-[#14532D] text-white rounded-md hover:bg-[#0F3F22] disabled:opacity-60 cursor-pointer"
              >
                {authBusy ? 'Verifying...' : 'Unlock Admin Dashboard'}
              </button>
              {envManaged && (
                <p className="text-[11px] text-[#787066]">
                  Credentials verified against server environment secrets.
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    );
  }

  const totalTokensInWallets = usersList.reduce((sum, u) => sum + (u.tokenBalance ?? 0), 0);
  const pendingPayoutTokens = earningsList
    .filter((e) => e.status === 'pending')
    .reduce((sum, e) => sum + e.creatorShareTokens, 0);

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <header className="border-b border-[#E2DACB] pb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#14532D] font-medium">
            <ShieldCheck className="w-4 h-4" />
            Admin System Monitor · Signed in as {adminUser}
          </div>
          <h1 className="font-display text-3xl font-medium text-[#1C1917]">
            NousVoix Operations &amp; Control
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={loadingData}
            onClick={() => void loadDashboardData(adminToken)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D6CEBE] bg-white rounded-md hover:bg-[#F3EFE6] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              setMetrics(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1C1917] text-white rounded-md hover:bg-[#332E2A] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock Admin
          </button>
        </div>
      </header>

      {!firebaseUser && (
        <div className="p-4 border border-[#FDE68A] bg-[#FFFBEB] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-[#92400E]">
          <span>
            Connect your authorized Google Admin account to monitor and edit live Firestore
            collections (Books, Users, Creator Earnings, and Vouchers).
          </span>
          <button
            type="button"
            onClick={onRequireGoogleAdmin}
            className="px-4 py-2 bg-[#92400E] text-white rounded-md font-medium whitespace-nowrap cursor-pointer"
          >
            Connect Admin Google Account
          </button>
        </div>
      )}

      {(feedback || errorMsg) && (
        <div
          className={`p-3.5 border text-xs flex items-center justify-between gap-4 ${
            errorMsg
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
          }`}
        >
          <span>{errorMsg ?? feedback}</span>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setErrorMsg(null);
            }}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFE6] border border-[#E2DACB] rounded-md w-fit">
        {(
          [
            { id: 'overview', label: 'System Health' },
            { id: 'books', label: `Catalog (${booksList.length})` },
            { id: 'users', label: `Accounts (${usersList.length})` },
            { id: 'economy', label: 'Earnings & Vouchers' },
            { id: 'settings', label: 'Platform Rules' },
          ] as { id: AdminSection; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              section === tab.id ? 'bg-white text-[#1C1917]' : 'text-[#575049]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-[#E2DACB] p-5">
              <p className="text-xs uppercase tracking-wider text-[#787066]">Server Runtime</p>
              <p className="font-mono-tabular text-2xl font-medium text-[#1C1917] mt-1">
                {metrics ? `${metrics.uptimeSeconds}s` : '—'}
              </p>
              <p className="text-xs text-[#575049] mt-1">
                {metrics ? `${metrics.memoryRssMb} MB RSS · ${metrics.nodeVersion}` : 'Loading'}
              </p>
            </div>
            <div className="bg-white border border-[#E2DACB] p-5">
              <p className="text-xs uppercase tracking-wider text-[#787066]">AI Localization &amp; TTS</p>
              <p className="font-mono-tabular text-2xl font-medium text-[#14532D] mt-1">
                {metrics?.geminiConfigured ? 'Connected' : 'Missing Key'}
              </p>
              <p className="text-xs text-[#575049] mt-1">
                {metrics ? `${metrics.allowedCadences.length} cadences · ${metrics.allowedVoices.length} voices` : ''}
              </p>
            </div>
            <div className="bg-white border border-[#E2DACB] p-5">
              <p className="text-xs uppercase tracking-wider text-[#787066]">Registered Wallets</p>
              <p className="font-mono-tabular text-2xl font-medium text-[#1C1917] mt-1">
                {usersList.length}
              </p>
              <p className="text-xs text-[#575049] mt-1 font-mono-tabular">
                {totalTokensInWallets.toFixed(2)} total tokens held
              </p>
            </div>
            <div className="bg-white border border-[#E2DACB] p-5">
              <p className="text-xs uppercase tracking-wider text-[#787066]">Community Editions</p>
              <p className="font-mono-tabular text-2xl font-medium text-[#1C1917] mt-1">
                {booksList.length}
              </p>
              <p className="text-xs text-[#575049] mt-1 font-mono-tabular">
                {pendingPayoutTokens.toFixed(2)} tok pending creator payout
              </p>
            </div>
          </div>

          <div className="bg-[#F3EFE6] border border-[#E2DACB] p-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-medium text-[#1C1917]">
                <Server className="w-4 h-4 text-[#14532D]" />
                Server Security Posture
              </div>
              <p className="text-[#575049] leading-relaxed">
                Admin portal verification mode: <span className="font-mono-tabular">{metrics?.adminAuthMode}</span>.
                Bearer sessions stay strictly in memory with HMAC-SHA256 signing and login rate limiting.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-medium text-[#1C1917]">
                <Database className="w-4 h-4 text-[#92400E]" />
                Cloud Firestore Monitoring
              </div>
              <p className="text-[#575049] leading-relaxed">
                Database modifications enforce verified admin identity via Firestore security rules
                across books, user roles/wallets, creator payouts, and token vouchers.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Catalog Moderation & Editing */}
      {section === 'books' && (
        <div className="space-y-6">
          {editingBook && (
            <form
              onSubmit={(e) => void handleSaveBookEdit(e)}
              className="bg-white border border-[#14532D] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-medium">Edit Edition: {editingBook.title}</h2>
                <button
                  type="button"
                  onClick={() => setEditingBook(null)}
                  className="text-xs underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1 block">
                  <span className="text-[#575049]">Title</span>
                  <input
                    type="text"
                    required
                    value={editingBook.title}
                    onChange={(e) => setEditingBook({ ...editingBook, title: e.target.value })}
                    className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-[#575049]">Read Cost (tok)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={editingBook.readTokenCost}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, readTokenCost: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[#575049]">Audio Cost (tok)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={editingBook.audioTokenCost}
                      onChange={(e) =>
                        setEditingBook({ ...editingBook, audioTokenCost: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
                    />
                  </label>
                </div>
              </div>
              <label className="space-y-1 block text-xs">
                <span className="text-[#575049]">Synopsis</span>
                <textarea
                  rows={2}
                  value={editingBook.synopsis}
                  onChange={(e) => setEditingBook({ ...editingBook, synopsis: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5]"
                />
              </label>
              <div className="flex flex-wrap items-center gap-6 text-xs">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingBook.safetyCleared}
                    onChange={(e) =>
                      setEditingBook({
                        ...editingBook,
                        safetyCleared: e.target.checked,
                        status: e.target.checked ? editingBook.status : 'draft',
                      })
                    }
                  />
                  Safety Cleared
                </label>
                <label className="inline-flex items-center gap-2">
                  <span>Status:</span>
                  <select
                    value={editingBook.status}
                    onChange={(e) =>
                      setEditingBook({
                        ...editingBook,
                        status: e.target.value as 'published' | 'draft',
                      })
                    }
                    className="border border-[#D6CEBE] rounded px-2 py-1"
                  >
                    <option value="published" disabled={!editingBook.safetyCleared}>
                      published
                    </option>
                    <option value="draft">draft</option>
                  </select>
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#14532D] text-white rounded-md font-medium cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E2DACB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3EFE6] border-b border-[#E2DACB] text-[#575049]">
                <tr>
                  <th className="p-3 font-medium">Title</th>
                  <th className="p-3 font-medium">Author</th>
                  <th className="p-3 font-medium">Cadence</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Pricing</th>
                  <th className="p-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DACB]">
                {booksList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#575049]">
                      No community-published Firestore books found yet.
                    </td>
                  </tr>
                ) : (
                  booksList.map((b) => (
                    <tr key={b.bookId}>
                      <td className="p-3 font-medium text-[#1C1917]">{b.title}</td>
                      <td className="p-3 text-[#575049]">{b.authorName}</td>
                      <td className="p-3 text-[#575049]">{b.regionalCadence}</td>
                      <td className="p-3">
                        <span className={b.status === 'published' ? 'text-[#14532D]' : 'text-[#92400E]'}>
                          {b.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono-tabular">
                        {b.readTokenCost} / {b.audioTokenCost} tok
                      </td>
                      <td className="p-3 text-right space-x-3">
                        <button
                          type="button"
                          onClick={() => setEditingBook(b)}
                          className="text-[#14532D] underline cursor-pointer"
                        >
                          Modify
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBook(b.bookId)}
                          className="text-[#991B1B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users & Wallet Adjustment */}
      {section === 'users' && (
        <div className="space-y-6">
          {editingUser && (
            <form
              onSubmit={(e) => void handleSaveUserEdit(e)}
              className="bg-white border border-[#14532D] p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-medium">
                  Modify Account: {editingUser.displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-[#575049]">Role</span>
                  <select
                    value={editingUser.role}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, role: e.target.value as 'reader' | 'writer' })
                    }
                    className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5]"
                  >
                    <option value="reader">reader</option>
                    <option value="writer">writer</option>
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-[#575049]">Token Balance</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100000"
                    value={editingUser.tokenBalance}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, tokenBalance: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#14532D] text-white rounded-md font-medium cursor-pointer"
              >
                Save Account Update
              </button>
            </form>
          )}

          <div className="bg-white border border-[#E2DACB] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3EFE6] border-b border-[#E2DACB] text-[#575049]">
                <tr>
                  <th className="p-3 font-medium">Display Name</th>
                  <th className="p-3 font-medium">Role</th>
                  <th className="p-3 font-medium">City</th>
                  <th className="p-3 font-medium">Wallet Balance</th>
                  <th className="p-3 font-medium">Monthly Period</th>
                  <th className="p-3 font-medium text-right">Modify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DACB]">
                {usersList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-[#575049]">
                      Connect Admin Google account to list user wallets.
                    </td>
                  </tr>
                ) : (
                  usersList.map((u) => (
                    <tr key={u.uid}>
                      <td className="p-3 font-medium text-[#1C1917]">{u.displayName}</td>
                      <td className="p-3 capitalize text-[#575049]">{u.role}</td>
                      <td className="p-3 text-[#575049]">{u.writerCity || '—'}</td>
                      <td className="p-3 font-mono-tabular text-[#14532D]">
                        {u.tokenBalance.toFixed(2)} tok
                      </td>
                      <td className="p-3 font-mono-tabular text-[#575049]">
                        {u.monthlyFreeClaimedPeriod}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => setEditingUser(u)}
                          className="text-[#14532D] underline cursor-pointer"
                        >
                          Edit Role / Tokens
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Creator Earnings & Vouchers */}
      {section === 'economy' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white border border-[#E2DACB] p-5 space-y-4">
            <h2 className="font-display text-lg font-medium">Creator Revenue Ledger</h2>
            <div className="divide-y divide-[#E2DACB] text-xs">
              {earningsList.length === 0 ? (
                <p className="py-4 text-[#575049]">No creator revenue records yet.</p>
              ) : (
                earningsList.map((er) => (
                  <div key={er.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#1C1917]">{er.bookTitle}</p>
                      <p className="text-[#575049] font-mono-tabular">
                        Share: {er.creatorShareTokens} tok · {er.accessMode} · {er.status}
                      </p>
                    </div>
                    {er.status === 'pending' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminMarkEarningClaimed(er.id);
                          await loadDashboardData(adminToken);
                        }}
                        className="px-3 py-1 bg-[#14532D] text-white rounded cursor-pointer"
                      >
                        Mark Settled
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E2DACB] p-5 space-y-4">
            <h2 className="font-display text-lg font-medium">Friend Token Vouchers</h2>
            <div className="divide-y divide-[#E2DACB] text-xs">
              {vouchersList.length === 0 ? (
                <p className="py-4 text-[#575049]">No token vouchers issued yet.</p>
              ) : (
                vouchersList.map((v) => (
                  <div key={v.voucherId} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-mono-tabular font-medium text-[#1C1917]">{v.voucherId}</p>
                      <p className="text-[#575049]">
                        From {v.senderName} · {v.amount} tok · {v.status}
                      </p>
                    </div>
                    {v.status === 'active' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminCancelVoucher(v.voucherId);
                          await loadDashboardData(adminToken);
                        }}
                        className="px-3 py-1 border border-[#FECACA] text-[#991B1B] rounded cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Platform Rules & Settings */}
      {section === 'settings' && settingsForm && (
        <form
          onSubmit={(e) => void handleSaveSystemSettings(e)}
          className="bg-white border border-[#E2DACB] p-6 lg:p-8 space-y-6 max-w-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#E2DACB] pb-3">
            <div>
              <h2 className="font-display text-xl font-medium text-[#1C1917]">
                Modify Platform Economics &amp; Notice
              </h2>
              <p className="text-xs text-[#575049]">
                Adjust live token exchange rates and editorial banner announcement
              </p>
            </div>
            <Sliders className="w-5 h-5 text-[#14532D]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1 block">
              <span className="text-[#575049]">Monthly Free Tokens</span>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={settingsForm.monthlyFreeTokens}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, monthlyFreeTokens: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[#575049]">Chapters per 1 Token</span>
              <input
                type="number"
                min="1"
                max="50"
                value={settingsForm.chaptersPerToken}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, chaptersPerToken: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[#575049]">Audio Cost Multiplier</span>
              <input
                type="number"
                step="0.5"
                min="1"
                max="5"
                value={settingsForm.audioWeightMultiplier}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    audioWeightMultiplier: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[#575049]">Creator Share (%)</span>
              <input
                type="number"
                min="10"
                max="95"
                value={settingsForm.creatorRevenueSharePct}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    creatorRevenueSharePct: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5] font-mono-tabular"
              />
            </label>
          </div>

          <label className="space-y-1 block text-xs">
            <span className="text-[#575049]">Platform Editorial Announcement (Optional)</span>
            <input
              type="text"
              maxLength={240}
              value={settingsForm.editorialNotice}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, editorialNotice: e.target.value })
              }
              placeholder="e.g., Buea & Bamenda Voices Anthology open for submissions"
              className="w-full px-3 py-2 border border-[#D6CEBE] rounded bg-[#FBF9F5]"
            />
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#14532D] text-white rounded-md hover:bg-[#0F3F22] cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            Apply System Settings
          </button>
        </form>
      )}
    </div>
  );
};
