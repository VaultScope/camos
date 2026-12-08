import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../lib/hooks', () => ({ useApi: vi.fn() }));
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
vi.mock('recharts', () => ({
  AreaChart: ({ children }: any) => children,
  Area: () => null,
  BarChart: ({ children }: any) => children,
  Bar: () => null,
  PieChart: ({ children }: any) => children,
  Pie: () => null,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
  ResponsiveContainer: ({ children }: any) => children,
  RadialBarChart: ({ children }: any) => children,
  RadialBar: () => null,
}));

import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
const mockApi = vi.mocked(api);
const mockUseApi = vi.mocked(useApi);

describe('BillingRouter', () => {
  it('renders invoices page at /invoices route', async () => {
    mockUseApi.mockReturnValue({ data: null, loading: false, error: null, refetch: vi.fn() });
    const BillingRouter = (await import('./BillingRouter')).default;
    render(<MemoryRouter initialEntries={['/invoices']}><BillingRouter /></MemoryRouter>);
    expect(screen.getByText(/Invoices/)).toBeDefined();
  });

  it('renders automations page at /automations route', async () => {
    mockUseApi.mockReturnValue({ data: null, loading: false, error: null, refetch: vi.fn() });
    const BillingRouter = (await import('./BillingRouter')).default;
    render(<MemoryRouter initialEntries={['/automations']}><BillingRouter /></MemoryRouter>);
    expect(screen.getByText(/Billing Automations/)).toBeDefined();
  });

  it('disables saving automations when the current settings fail to load', async () => {
    mockUseApi.mockReturnValue({ data: null, loading: false, error: null, refetch: vi.fn() });
    mockApi.get.mockRejectedValueOnce(new Error('HTTP 500'));
    const BillingRouter = (await import('./BillingRouter')).default;
    render(<MemoryRouter initialEntries={['/automations']}><BillingRouter /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('HTTP 500'));
    const save = screen.getByRole('button', { name: 'Save Changes' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(mockApi.put).not.toHaveBeenCalled();
  });

  it('saves the loaded grace period and auto-suspend values', async () => {
    mockUseApi.mockReturnValue({ data: null, loading: false, error: null, refetch: vi.fn() });
    mockApi.get.mockResolvedValueOnce([
      { key: 'grace_period_days', value: 14 },
      { key: 'auto_suspend_enabled', value: true },
    ]);
    mockApi.put.mockResolvedValueOnce({});
    const BillingRouter = (await import('./BillingRouter')).default;
    render(<MemoryRouter initialEntries={['/automations']}><BillingRouter /></MemoryRouter>);
    await waitFor(() => expect((screen.getByLabelText(/Grace period/) as HTMLSelectElement).value).toBe('14'));
    fireEvent.change(screen.getByLabelText(/Suspend services/), { target: { value: 'off' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() =>
      expect(mockApi.put).toHaveBeenCalledWith('/admin/settings', [
        { key: 'grace_period_days', value: 14 },
        { key: 'auto_suspend_enabled', value: false },
      ]),
    );
  });

  it('shows the effective defaults when only legacy string values are stored', async () => {
    mockUseApi.mockReturnValue({ data: null, loading: false, error: null, refetch: vi.fn() });
    mockApi.get.mockResolvedValueOnce([
      { key: 'grace_period_days', value: '3' },
      { key: 'auto_suspend_enabled', value: 'Disabled' },
    ]);
    const BillingRouter = (await import('./BillingRouter')).default;
    render(<MemoryRouter initialEntries={['/automations']}><BillingRouter /></MemoryRouter>);
    await waitFor(() => expect((screen.getByRole('button', { name: 'Save Changes' }) as HTMLButtonElement).disabled).toBe(false));
    expect((screen.getByLabelText(/Grace period/) as HTMLSelectElement).value).toBe('7');
    expect((screen.getByLabelText(/Suspend services/) as HTMLSelectElement).value).toBe('on');
  });
});
