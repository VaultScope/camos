import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation(() => new Promise(() => {})),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock('../lib/auth', () => ({
  getStoredClaims: () => ({ sub: 's1', email: 'a@vs.de', role: 'admin' }),
  isAuthenticated: () => true, logout: vi.fn(), hasPermission: () => true,
}));

import { api } from '../lib/api';
const mockApi = vi.mocked(api);

const stored = [
  { key: 'companyName', value: 'VaultScope GmbH', updated_at: '2026-01-01T00:00:00Z' },
  { key: 'taxMode', value: 'small_business', updated_at: '2026-01-01T00:00:00Z' },
  { key: 'smtpPass', value: '••••••••', updated_at: '2026-01-01T00:00:00Z' },
  { key: 'stripe_live_secret_key', value: { configured: true }, updated_at: '2026-01-01T00:00:00Z' },
  { key: 'stripe_webhook_secret', value: '', updated_at: '2026-01-01T00:00:00Z' },
  { key: 'stripe_sandbox_secret_key', value: '***', updated_at: '2026-01-01T00:00:00Z' },
  { key: 'pelican_app_api_key', value: { configured: true }, updated_at: '2026-01-01T00:00:00Z' },
  { key: 'cloudflare_api_token', value: { configured: true }, updated_at: '2026-01-01T00:00:00Z' },
];

async function renderAt(path: string) {
  const Settings = (await import('./Settings')).default;
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/settings/:section?" element={<Settings />} />
      </Routes>
    </MemoryRouter>,
  );
}

function loadStored() {
  mockApi.get.mockImplementation(((url: string) =>
    url === '/admin/settings' ? Promise.resolve(stored) : new Promise(() => {})) as never);
}

const sentKeys = (call: number) => (mockApi.put.mock.calls[call][1] as Array<{ key: string }>).map((e) => e.key);

describe('Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.get.mockImplementation(() => new Promise(() => {}));
    mockApi.put.mockResolvedValue({ ok: true });
  });

  it('renders page title and loading state', async () => {
    await renderAt('/settings');
    expect(screen.getByText(/Global Settings/)).toBeDefined();
    expect(screen.getByText(/Loading settings/)).toBeDefined();
  });

  it('shows one section at a time with a section menu', async () => {
    loadStored();
    await renderAt('/settings');
    expect(await screen.findByDisplayValue('VaultScope GmbH')).toBeDefined();
    const nav = screen.getByRole('navigation', { name: 'Settings sections' });
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toContain('Company');
    expect(screen.queryByPlaceholderText('https://ocd.vaultscope.de')).toBeNull();
  });

  it('opens a section from the URL; unknown sections fall back to Company', async () => {
    loadStored();
    const { unmount } = await renderAt('/settings/ocd');
    expect(await screen.findByPlaceholderText('https://ocd.vaultscope.de')).toBeDefined();
    expect(screen.getByText(/\*\.vaultscope\.dev/)).toBeDefined();
    expect(screen.getByPlaceholderText('Auto-detected for vaultscope.dev')).toBeDefined();
    unmount();
    await renderAt('/settings/nope');
    expect(await screen.findByDisplayValue('VaultScope GmbH')).toBeDefined();
  });

  it('counts unsaved changes, can discard them, and saves only changes and never-stored defaults', async () => {
    loadStored();
    await renderAt('/settings/company');
    const name = (await screen.findByDisplayValue('VaultScope GmbH')) as HTMLInputElement;
    expect(screen.getByText('No unsaved changes')).toBeDefined();

    fireEvent.change(name, { target: { value: 'VaultScope AG' } });
    expect(screen.getByText('1 unsaved change')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Discard/ }));
    expect(name.value).toBe('VaultScope GmbH');
    expect(screen.getByText('No unsaved changes')).toBeDefined();

    fireEvent.change(name, { target: { value: 'VaultScope AG' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledTimes(1));
    const keys = sentKeys(0);
    expect(mockApi.put.mock.calls[0][1]).toContainEqual({ key: 'companyName', value: 'VaultScope AG' });
    expect(keys).not.toContain('taxMode'); // stored and unchanged
    expect(keys).toContain('reliablesite_markup_percent'); // default never stored
    for (const secret of ['smtpPass', 'stripe_live_secret_key', 'stripe_webhook_secret', 'stripe_sandbox_secret_key', 'pelican_app_api_key', 'cloudflare_api_token']) {
      expect(keys).not.toContain(secret);
    }
    expect(await screen.findByText('All changes saved')).toBeDefined();
  });

  it('sends a secret only when a new one is entered', async () => {
    loadStored();
    await renderAt('/settings/email');
    const smtp = (await screen.findByPlaceholderText('Configured — enter new password to replace')) as HTMLInputElement;
    expect(smtp.value).toBe('');
    fireEvent.change(smtp, { target: { value: 'new-smtp-secret-2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledTimes(1));
    expect(mockApi.put.mock.calls[0][1]).toContainEqual({ key: 'smtpPass', value: 'new-smtp-secret-2026' });
    await waitFor(() => expect(smtp.value).toBe(''));
    // Nothing changed since: saving again sends nothing (and never the secret).
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await new Promise((r) => setTimeout(r, 20));
    expect(mockApi.put).toHaveBeenCalledTimes(1);
    expect(sentKeys(0)).toContain('smtpPass');
  });
});
