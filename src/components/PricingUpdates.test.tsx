import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PricingUpdates, type PriceChangeEvent } from './PricingUpdates';

vi.mock('../lib/hooks', () => ({ useApi: vi.fn() }));
import { useApi } from '../lib/hooks';
const mockUseApi = vi.mocked(useApi);

const events: PriceChangeEvent[] = [
  {
    id: 'ev-1',
    source: 'hetzner_cloud_sync',
    title: 'Price change: CX22 (cx22) (Hetzner Cloud sync)',
    actor_email: null,
    changes: [{ kind: 'offer', id: 'cx22', name: 'CX22 (cx22)', field: 'provider_cost', old: '4.59', new: '7.10' }],
    affected_products: [
      { id: 'p-1', name: 'VPS S', price: '6.99', cost: '4.59', provider_cost: '7.10', margin: '-0.11', at_or_below_cost: true },
    ],
    created_at: '2026-12-09T10:00:00Z',
  },
  {
    id: 'ev-2',
    source: 'staff_edit',
    title: 'Price change: Storage 1TB (Staff edit)',
    actor_email: 'jane@vaultscope.de',
    changes: [{ kind: 'product', id: 'p-2', name: 'Storage 1TB', field: 'price', old: '10.00', new: '8.00' }],
    affected_products: [
      { id: 'p-2', name: 'Storage 1TB', price: '8.00', cost: '3.00', provider_cost: null, margin: '5.00', at_or_below_cost: false },
    ],
    created_at: '2026-12-08T10:00:00Z',
  },
];

const ok = (data: unknown) => ({ data, loading: false, error: null, refetch: vi.fn() }) as never;

describe('PricingUpdates', () => {
  beforeEach(() => mockUseApi.mockReset());

  it('lists recent price changes with source, author and a below-cost warning', () => {
    mockUseApi.mockReturnValue(ok(events));
    render(<MemoryRouter><PricingUpdates /></MemoryRouter>);
    expect(mockUseApi).toHaveBeenCalledWith('/admin/pricing-changes?days=30&limit=8');
    expect(screen.getByText('Price change: CX22 (cx22) (Hetzner Cloud sync)')).toBeDefined();
    expect(screen.getByText(/Hetzner Cloud sync · automatic · 1 change · 1 product/)).toBeDefined();
    expect(screen.getByText(/Staff edit · jane@vaultscope.de/)).toBeDefined();
    expect(screen.getByText(/1 at\/below cost/)).toBeDefined();
  });

  it('expands to show before/after values and the affected products', () => {
    mockUseApi.mockReturnValue(ok(events));
    render(<MemoryRouter><PricingUpdates /></MemoryRouter>);
    const row = screen.getByText('Price change: CX22 (cx22) (Hetzner Cloud sync)').closest('button')!;
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('€4.59', { selector: 'td.line-through' })).toBeDefined();
    expect(screen.getAllByText('€7.10').length).toBeGreaterThan(0);
    expect(screen.getByText(/\+54\.7%/)).toBeDefined();
    expect(screen.getByText('Provider price', { selector: 'th' })).toBeDefined();
    const link = screen.getByRole('link', { name: 'VPS S' });
    expect(link.getAttribute('href')).toBe('/products?edit=p-1');
    expect(screen.getByText('€-0.11')).toBeDefined();
  });

  it('shows an empty state and load errors honestly', () => {
    mockUseApi.mockReturnValue(ok([]));
    const { unmount } = render(<MemoryRouter><PricingUpdates /></MemoryRouter>);
    expect(screen.getByText('No price changes in the last 30 days.')).toBeDefined();
    unmount();
    mockUseApi.mockReturnValue({ data: null, loading: false, error: 'Forbidden', refetch: vi.fn() } as never);
    render(<MemoryRouter><PricingUpdates /></MemoryRouter>);
    expect(screen.getByText("Couldn't load price changes: Forbidden")).toBeDefined();
  });
});
