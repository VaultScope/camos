import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../lib/hooks', () => ({ useApi: vi.fn() }));
vi.mock('../lib/auth', () => ({
  getStoredClaims: () => ({ sub: 's1', email: 'a@vs.de', role: 'admin' }),
  isAuthenticated: () => true, logout: vi.fn(), hasPermission: () => true,
}));
// Charts need layout; the tests check data and controls.
vi.mock('recharts', async () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Nothing = () => null;
  return {
    ResponsiveContainer: Pass, AreaChart: Pass, BarChart: Pass, Area: Nothing, Bar: Pass, XAxis: Nothing, YAxis: Nothing,
    CartesianGrid: Nothing, Tooltip: Nothing, LabelList: Nothing,
  };
});

import { useApi } from '../lib/hooks';
const mockUseApi = vi.mocked(useApi);

const report = {
  from: '2026-11-12', to: '2026-12-11',
  traffic: {
    visits: 200,
    daily: [{ day: '2026-12-10', visits: 120 }, { day: '2026-12-11', visits: 80 }],
    sources: [{ source: 'newsletter', medium: 'email', visits: 150 }, { source: '(direct)', medium: '(none)', visits: 50 }],
    campaigns: [{ campaign: 'spring', source: 'newsletter', visits: 150 }],
    landings: [{ landing: '/game-servers', visits: 160 }],
  },
  conversions: {
    signups: 10, orders: 4, paid_orders: 3, attributed_signups: 6, attributed_orders: 3,
    by_source: [{ source: 'newsletter', medium: 'email', visits: 150, signups: 6, orders: 3, revenue_net: '36.00' }],
  },
  products: [{ id: 'p1', name: 'Minecraft 4GB', category: 'gameserver', orders: 4, trials: 1, active: 3, revenue_net: '36.00', top_sources: [{ source: 'newsletter', orders: 3 }] }],
  customers: { new: 10, daily: [{ day: '2026-12-11', customers: 10 }], total: 40, with_services: 12, paying: 9, avg_days_to_first_order: 1.5 },
  partners: [{ id: 'pa', slug: 'nodvard', name: 'Nodvard', active: true, clicks: 30, conversions_total: 5, product: 'Deck', orders: 2, active_services: 2, revenue_net: '0' }],
};

describe('Analytics', () => {
  beforeEach(() => {
    mockUseApi.mockReset();
    mockUseApi.mockReturnValue({ data: report, loading: false, error: null, refetch: vi.fn() } as never);
  });

  it('shows traffic by default and switches tabs', async () => {
    const Analytics = (await import('./Analytics')).default;
    render(<MemoryRouter><Analytics /></MemoryRouter>);
    expect(screen.getByText('200')).toBeDefined();
    expect(screen.getAllByText('spring').length).toBeGreaterThan(0);
    expect(mockUseApi.mock.calls[0][0]).toMatch(/^\/admin\/analytics\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/);

    fireEvent.click(screen.getByRole('tab', { name: 'Conversions' }));
    expect(screen.getByText('6 with a known source')).toBeDefined();
    expect(screen.getByText('2.0%')).toBeDefined(); // 3 orders / 150 visits

    fireEvent.click(screen.getByRole('tab', { name: 'Products' }));
    expect(screen.getAllByText('Minecraft 4GB').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: 'Customers' }));
    expect(screen.getByText('1.5')).toBeDefined();

    fireEvent.click(screen.getByRole('tab', { name: 'Partners' }));
    expect(screen.getByText('/partners/nodvard')).toBeDefined();
  });

  it('asks for a new range when a preset is chosen', async () => {
    const Analytics = (await import('./Analytics')).default;
    render(<MemoryRouter><Analytics /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    const last = mockUseApi.mock.calls[mockUseApi.mock.calls.length - 1][0] as string;
    const [, from, to] = last.match(/from=([\d-]+)&to=([\d-]+)/)!;
    expect((Date.parse(to) - Date.parse(from)) / 86400000).toBe(6);
  });
});
