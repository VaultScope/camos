import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('../components/Toast', async () => {
  const actual = await vi.importActual<typeof import('../components/Toast')>('../components/Toast');
  return { ...actual, useToast: () => toast };
});
vi.mock('../lib/hooks', () => ({ useApi: vi.fn() }));
vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
const perms = { manage: true };
vi.mock('../lib/auth', () => ({
  getStoredClaims: () => ({ sub: 's1', email: 'a@vs.de', role: 'admin' }),
  isAuthenticated: () => true,
  logout: vi.fn(),
  hasPermission: (p: string) => p !== 'webhooks.manage' || perms.manage,
  permissionSatisfies: () => true,
  syncStoredPermissions: vi.fn(),
}));

import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { renderWithProviders } from '../test/utils';
import Webhooks, { type WebhookItem, type WebhookEventDef } from './Webhooks';

const mockUseApi = vi.mocked(useApi);
const mockApi = vi.mocked(api);
const refetch = vi.fn();

const events: WebhookEventDef[] = [
  { id: 'order.created', group: 'Orders', label: 'New order', description: 'A customer placed an order.' },
  { id: 'ticket.created', group: 'Support', label: 'New ticket', description: 'A customer opened a ticket.' },
  { id: 'ticket.customer_reply', group: 'Support', label: 'Customer replied', description: 'Reply.' },
];

const hook = (over: Partial<WebhookItem> = {}): WebhookItem => ({
  id: 'w1',
  name: '#orders',
  kind: 'discord',
  url_hint: 'discord.com · webhook …6789',
  events: ['order.created'],
  enabled: true,
  signed: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  last_delivery_at: null,
  last_status: null,
  last_error: null,
  sent_24h: 0,
  failed_24h: 0,
  pending: 0,
  ...over,
});

function setup(hooks: WebhookItem[]) {
  mockUseApi.mockImplementation(((path: string | null) => {
    if (path === '/admin/webhooks') return { data: hooks, loading: false, error: null, refetch };
    if (path === '/admin/webhooks/events') return { data: events, loading: false, error: null, refetch };
    if (path?.endsWith('/deliveries'))
      return {
        data: [
          { id: 'd1', event: 'order.created', status: 'failed', attempts: 5, response_status: 404, error: 'HTTP 404 Unknown Webhook', is_test: false, payload: { title: 'New order: SFTP' }, created_at: '2026-12-08T10:00:00Z', delivered_at: null, next_attempt_at: '2026-12-08T10:00:00Z' },
        ],
        loading: false,
        error: null,
        refetch,
      };
    return { data: null, loading: false, error: null, refetch };
  }) as typeof useApi);
  return renderWithProviders(<Webhooks />);
}

describe('Webhooks page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    perms.manage = true;
  });

  it('creates a Discord webhook with chosen events', async () => {
    mockApi.post.mockResolvedValueOnce({ ...hook(), secret: null });
    setup([]);
    fireEvent.click(screen.getByRole('button', { name: /Add your first webhook/ }));
    const dialog = screen.getByRole('dialog', { name: 'New webhook' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create webhook' }));
    expect(await within(dialog).findByRole('alert')).toHaveProperty('textContent', 'Give the webhook a name.');

    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: '#support' } });
    fireEvent.change(within(dialog).getByLabelText('Webhook URL'), { target: { value: 'https://discord.com/api/webhooks/1/abc' } });
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'All' })[1]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create webhook' }));

    await waitFor(() =>
      expect(mockApi.post).toHaveBeenCalledWith('/admin/webhooks', {
        name: '#support',
        kind: 'discord',
        url: 'https://discord.com/api/webhooks/1/abc',
        events: ['ticket.created', 'ticket.customer_reply'],
        enabled: true,
      }),
    );
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the JSON signing secret once after creating', async () => {
    mockApi.post.mockResolvedValueOnce({ ...hook({ kind: 'json', signed: true }), secret: 'whsec_abc' });
    setup([]);
    fireEvent.click(screen.getByRole('button', { name: /New webhook/ }));
    const dialog = screen.getByRole('dialog', { name: 'New webhook' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'n8n' } });
    fireEvent.change(within(dialog).getByLabelText('Type'), { target: { value: 'json' } });
    fireEvent.change(within(dialog).getByLabelText('Webhook URL'), { target: { value: 'https://n8n.example.com/x' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /New order/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create webhook' }));
    expect(await screen.findByText('whsec_abc')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'I saved the secret' }));
    expect(screen.queryByText('whsec_abc')).toBeNull();
  });

  it('edits without resending the URL, sends tests and lists failures', async () => {
    mockApi.put.mockResolvedValue(hook());
    mockApi.post.mockResolvedValueOnce({ ok: false, status: 404, error: 'HTTP 404 Unknown Webhook', event: 'order.created' });
    setup([hook({ last_status: 'error', last_error: 'HTTP 404 Unknown Webhook', failed_24h: 2 })]);

    expect(screen.getByText('Last delivery failed')).toBeDefined();
    expect(screen.getByText('24h: 0 sent · 2 failed')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Edit #orders' }));
    const edit = screen.getByRole('dialog', { name: 'Edit webhook' });
    fireEvent.change(within(edit).getByLabelText('Name'), { target: { value: '#sales' } });
    fireEvent.click(within(edit).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mockApi.put).toHaveBeenCalledWith('/admin/webhooks/w1', { name: '#sales', events: ['order.created'], enabled: true }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Test/ }));
    fireEvent.click(screen.getByRole('button', { name: /Send test/ }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith('/admin/webhooks/w1/test', { event: 'order.created' }));
    expect(await screen.findByText('Failed: HTTP 404 Unknown Webhook')).toBeDefined();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /History/ }));
    expect(await screen.findByText('New order: SFTP')).toBeDefined();
  });

  it('pauses, deletes and hides management for read-only staff', async () => {
    mockApi.delete.mockResolvedValueOnce({ deleted: true });
    mockApi.put.mockResolvedValueOnce(hook({ enabled: false }));
    const { unmount } = setup([hook()]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable #orders' }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledWith('/admin/webhooks/w1', { enabled: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete #orders' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete webhook?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mockApi.delete).toHaveBeenCalledWith('/admin/webhooks/w1'));
    unmount();

    perms.manage = false;
    setup([hook()]);
    expect(screen.queryByRole('button', { name: /New webhook/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Test/ })).toBeNull();
    expect(screen.getByRole('button', { name: /History/ })).toBeDefined();
  });
});
