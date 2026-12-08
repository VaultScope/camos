import { screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ProviderOffer, ProviderStatus } from '../lib/types';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('../components/Toast', async () => {
  const actual = await vi.importActual<typeof import('../components/Toast')>('../components/Toast');
  return { ...actual, useToast: () => toast };
});

vi.mock('../lib/hooks', () => ({ useApi: vi.fn() }));
vi.mock('../lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
const perms = { manage: true };
vi.mock('../lib/auth', () => ({
  getStoredClaims: () => ({ sub: 's1', email: 'a@vs.de', role: 'admin' }),
  isAuthenticated: () => true,
  logout: vi.fn(),
  hasPermission: (p: string) => p !== 'products.manage' || perms.manage,
  permissionSatisfies: () => true,
  syncStoredPermissions: vi.fn(),
}));

import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { renderWithProviders } from '../test/utils';
import Providers from './Providers';

const mockUseApi = vi.mocked(useApi);
const mockApi = vi.mocked(api);

const status = (over: Partial<ProviderStatus>): ProviderStatus => ({
  id: 'hetzner_cloud',
  name: 'Hetzner Cloud',
  description: 'Cloud server types',
  configured: true,
  credentials: ['HETZNER_API_TOKEN'],
  offers_total: 2,
  offers_available: 1,
  linked_products: 1,
  cost_drift_products: 1,
  last_run: null,
  auto_sync_hours: 6,
  ...over,
});

const offer = (over: Partial<ProviderOffer>): ProviderOffer => ({
  provider: 'hetzner_cloud',
  offer_id: 'cx22',
  kind: 'cloud',
  name: 'Hetzner Cloud CX22',
  specs: { cpu: '2 vCPU (shared x86)', ram: '4 GB RAM', disk: '40 GB NVMe' },
  locations: ['fsn1', 'nbg1'],
  monthly_net: '4.1900',
  setup_net: '0',
  hourly_net: '0.0067',
  previous_monthly_net: '3.7900',
  price_changed_at: '2026-12-01T00:00:00Z',
  currency: 'EUR',
  available: true,
  deprecated: false,
  synced_at: '2026-12-08T10:00:00Z',
  suggested_price: '5.24',
  linked_products: [{ id: 'p1', name: 'Cloud S', cost: '3.79', price: '4.99', hidden: false, cost_drift: true }],
  ...over,
});

const PROVIDERS = [
  status({}),
  status({ id: 'hetzner_robot', name: 'Hetzner Robot', configured: false, credentials: ['HETZNER_ROBOT_USER', 'HETZNER_ROBOT_PASSWORD'], offers_total: 0, offers_available: 0, linked_products: 0, cost_drift_products: 0 }),
  status({ id: 'reliablesite', name: 'ReliableSite', cost_drift_products: null, auto_sync_hours: null }),
];
const OFFERS = [offer({}), offer({ offer_id: 'cx11', name: 'Hetzner Cloud CX11', available: false, deprecated: true, linked_products: [], previous_monthly_net: null })];

function setup(offers: ProviderOffer[] = OFFERS) {
  const refetch = vi.fn();
  mockUseApi.mockImplementation((path: string | null) => {
    if (path === '/admin/providers') return { data: PROVIDERS, loading: false, error: null, refetch };
    if (path?.endsWith('/offers')) return { data: offers, loading: false, error: null, refetch };
    if (path?.endsWith('/runs')) return { data: [], loading: false, error: null, refetch };
    return { data: null, loading: false, error: null, refetch };
  });
  return renderWithProviders(<Providers />, { route: '/providers' });
}

describe('Providers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    perms.manage = true;
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('shows each provider with its connection state and missing credentials', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'Hetzner Cloud offers' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getAllByText('Connected')).toHaveLength(2);
    expect(screen.getByText('Not configured')).toBeInTheDocument();
    expect(screen.getByText('HETZNER_ROBOT_USER')).toBeInTheDocument();
    expect(screen.getByText('Manual sync only')).toBeInTheDocument();
  });

  it('lists orderable offers with price change, suggested price and drift', () => {
    setup();
    expect(screen.getByText('Hetzner Cloud CX22')).toBeInTheDocument();
    // Deprecated offer hidden while "Orderable only" is on.
    expect(screen.queryByText('Hetzner Cloud CX11')).not.toBeInTheDocument();
    expect(screen.getByText(/was €3\.79/)).toBeInTheDocument();
    expect(screen.getByText('€5.24')).toBeInTheDocument();
    expect(screen.getByText('cost drift')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Orderable only'));
    expect(screen.getByText('Hetzner Cloud CX11')).toBeInTheDocument();
    expect(screen.getByText('Deprecated')).toBeInTheDocument();
  });

  it('links "Create product" to a prefilled product editor', () => {
    setup();
    expect(screen.getByRole('link', { name: /Create product/ }).getAttribute('href')).toBe('/products/new?provider=hetzner_cloud&offer=cx22');
  });

  it('filters offers by search text', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Search offers'), { target: { value: 'nothing-like-this' } });
    expect(screen.getByText('No offers match these filters.')).toBeInTheDocument();
  });

  it('syncs a provider and reports the result', async () => {
    mockApi.post.mockResolvedValueOnce({ ok: true, offers_seen: 30, offers_added: 2, offers_removed: 1, price_changes: 3 });
    setup();
    const buttons = screen.getAllByRole('button', { name: /Sync now/ });
    // The unconfigured provider cannot be synced.
    expect(buttons[1]).toBeDisabled();
    await act(async () => {
      fireEvent.click(buttons[0]);
    });
    expect(mockApi.post).toHaveBeenCalledWith('/admin/providers/hetzner_cloud/sync', {});
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/30 offers, 2 new, 1 gone, 3 price changes/)));
  });

  it('applies the provider cost only to drifted products and warns about losses', async () => {
    mockApi.post.mockResolvedValueOnce([{ id: 'p1', name: 'Cloud S', old_cost: '3.79', new_cost: '4.19', price: '3.99', at_or_below_cost: true }]);
    setup();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Apply cost to 1' }));
    });
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog', { name: /Update cost of 1 product/ })).getByRole('button', { name: 'Update cost' }));
    });
    expect(mockApi.post).toHaveBeenCalledWith('/admin/providers/hetzner_cloud/apply-costs', { product_ids: ['p1'] });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/at or below cost: Cloud S/)));
  });

  it('hides write actions from staff without products.manage', () => {
    perms.manage = false;
    setup();
    expect(screen.queryByRole('button', { name: /Sync now/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Create product/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apply cost/ })).not.toBeInTheDocument();
  });

  it('explains what to do when a provider has no offers yet', () => {
    setup([]);
    expect(screen.getByText('No offers yet. Run a sync to load the catalog.')).toBeInTheDocument();
  });
});
