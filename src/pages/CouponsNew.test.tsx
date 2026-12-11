import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { mockCoupon } from '../test/utils';

vi.mock('../lib/hooks', () => ({ useApi: vi.fn() }));
vi.mock('../lib/auth', () => ({
  getStoredClaims: () => ({ sub: 's1', email: 'a@vs.de', role: 'admin' }),
  isAuthenticated: () => true, logout: vi.fn(), hasPermission: () => true,
}));

import { useApi } from '../lib/hooks';
const mockUseApi = vi.mocked(useApi);

describe('CouponsNew', () => {
  beforeEach(() => {
    mockUseApi.mockReturnValue({ data: null, loading: false, error: null, refetch: vi.fn() });
  });

  it('renders page title', async () => {
    const Coupons = (await import('./CouponsNew')).default;
    render(<MemoryRouter><Coupons /></MemoryRouter>);
    expect(screen.getByText(/Coupons/)).toBeDefined();
  });

  it('renders search input', async () => {
    const Coupons = (await import('./CouponsNew')).default;
    render(<MemoryRouter><Coupons /></MemoryRouter>);
    expect(screen.getByPlaceholderText(/Search coupons/)).toBeDefined();
  });

  it('renders coupons after load', async () => {
    mockUseApi.mockReturnValue({ data: [mockCoupon], loading: false, error: null, refetch: vi.fn() });
    const Coupons = (await import('./CouponsNew')).default;
    render(<MemoryRouter><Coupons /></MemoryRouter>);
    expect(screen.getByText('SAVE20')).toBeDefined();
  });

  it('renders create coupon button', async () => {
    const Coupons = (await import('./CouponsNew')).default;
    render(<MemoryRouter><Coupons /></MemoryRouter>);
    expect(screen.getByText(/Create Coupon/)).toBeDefined();
  });
});

describe('CouponsNew editing', () => {
  const put = vi.fn();
  const post = vi.fn();
  beforeEach(() => {
    put.mockReset().mockResolvedValue({});
    post.mockReset().mockResolvedValue({});
  });

  it('creates a coupon with duration, limits and locks', async () => {
    vi.doMock('../lib/api', () => ({ api: { post, put, delete: vi.fn() } }));
    vi.resetModules();
    const hooks = await import('../lib/hooks');
    vi.mocked(hooks.useApi).mockImplementation(((path: string | null) =>
      path === '/admin/products'
        ? { data: [{ id: 'p1', name: 'Minecraft 4GB', category: 'gameserver', hidden: true }], loading: false, error: null, refetch: vi.fn() }
        : { data: [], loading: false, error: null, refetch: vi.fn() }) as never);
    const { fireEvent } = await import('@testing-library/react');
    const Coupons = (await import('./CouponsNew')).default;
    render(<MemoryRouter><Coupons /></MemoryRouter>);
    fireEvent.click(screen.getByText(/Create Coupon/));
    fireEvent.change(screen.getByLabelText(/^Code/), { target: { value: 'spring-26!' } });
    fireEvent.change(screen.getByLabelText(/^Discount \*/), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText(/How long/), { target: { value: 'repeating' } });
    fireEvent.change(screen.getByLabelText(/Number of payments/), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText(/Total uses/), { target: { value: '50' } });
    fireEvent.click(screen.getByLabelText(/Game servers/));
    fireEvent.click(screen.getByLabelText(/Minecraft 4GB/));
    fireEvent.click(screen.getAllByText(/Create Coupon/).pop()!);
    await vi.waitFor(() => expect(post).toHaveBeenCalled());
    const [url, body] = post.mock.calls[0];
    expect(url).toBe('/admin/coupons');
    expect(body).toMatchObject({
      code: 'SPRING-26',
      discount_type: 'percentage',
      discount_value: 25,
      duration: 'repeating',
      duration_cycles: 6,
      usage_limit: 50,
      per_customer_limit: 1,
      categories: ['gameserver'],
      product_ids: ['p1'],
    });
  });

  it('disables a coupon by saving all its settings with the new status', async () => {
    vi.doMock('../lib/api', () => ({ api: { post, put, delete: vi.fn() } }));
    vi.resetModules();
    const hooks = await import('../lib/hooks');
    const coupon = { ...mockCoupon, duration: 'forever', categories: ['vps'], product_ids: [], per_customer_limit: 2 };
    vi.mocked(hooks.useApi).mockImplementation(((path: string | null) =>
      path === '/admin/coupons'
        ? { data: [coupon], loading: false, error: null, refetch: vi.fn() }
        : { data: [], loading: false, error: null, refetch: vi.fn() }) as never);
    const { fireEvent } = await import('@testing-library/react');
    const Coupons = (await import('./CouponsNew')).default;
    render(<MemoryRouter><Coupons /></MemoryRouter>);
    expect(screen.getByText('Every payment')).toBeDefined();
    fireEvent.click(screen.getByText('Disable'));
    await vi.waitFor(() => expect(put).toHaveBeenCalled());
    expect(put.mock.calls[0][0]).toBe('/admin/coupons/coupon-1');
    expect(put.mock.calls[0][1]).toMatchObject({ status: 'disabled', duration: 'forever', categories: ['vps'], per_customer_limit: 2, discount_value: 20 });
  });
});
