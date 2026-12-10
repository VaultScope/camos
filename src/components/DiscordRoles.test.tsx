import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('./Toast', () => ({ useToast: () => toast }));
vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
import { api } from '../lib/api';
import { DiscordRolesSettings, type DiscordSettingsValues, type DiscordStatus } from './DiscordRolesSettings';
import { CustomerDiscordCard, type CustomerDiscord } from './CustomerDiscordCard';

const mApi = vi.mocked(api);

const status: DiscordStatus = {
  enabled: true,
  oauth_ready: true,
  bot_ready: true,
  client_id_set: true,
  client_secret_set: true,
  bot_token_set: true,
  guild_id_valid: true,
  partner_role_id_valid: true,
  verified_customer_role_id_valid: false,
  metadata_registered_at: null,
  redirect_uri: 'https://vaultscope.de/dashboard/discord/callback',
  verification_url: 'https://vaultscope.de/discord/link',
  linked_customers: 3,
  failing_links: 1,
  fields: [{ key: 'ocd', name: 'OCD apps', description: 'Running OCD container apps' }],
};

const values: DiscordSettingsValues = {
  discord_enabled: true,
  discord_client_id: '100000000000000001',
  discord_client_secret: '',
  discord_bot_token: '',
  discord_guild_id: '123',
  discord_partner_role_id: '',
  discord_verified_customer_role_id: '',
};

describe('DiscordRolesSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mApi.get.mockResolvedValue(status as never);
  });

  it('shows the URLs to copy, setup health, and flags invalid IDs', async () => {
    render(<DiscordRolesSettings values={values} configuredSecrets={{ discord_bot_token: true }} onChange={vi.fn()} />);
    expect(await screen.findByDisplayValue(status.redirect_uri)).toBeDefined();
    expect(screen.getByDisplayValue(status.verification_url)).toBeDefined();
    expect(screen.getByText('Fields not registered yet')).toBeDefined();
    expect(screen.getByText(/3 linked accounts/)).toBeDefined();
    expect(screen.getByText(/1 with errors/)).toBeDefined();
    expect(screen.getByText('Configured')).toBeDefined();
    expect(screen.getByLabelText('Server (Guild) ID').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('Application (Client) ID').getAttribute('aria-invalid')).toBe('false');
  });

  it('passes edits up and registers the linked-role fields', async () => {
    const onChange = vi.fn();
    mApi.post.mockResolvedValue({ ok: true } as never);
    render(<DiscordRolesSettings values={values} configuredSecrets={{}} onChange={onChange} />);
    await screen.findByDisplayValue(status.redirect_uri);
    fireEvent.change(screen.getByLabelText('Partner Role ID'), { target: { value: ' 300000000000000003 ' } });
    expect(onChange).toHaveBeenCalledWith('discord_partner_role_id', '300000000000000003');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Register on Discord/ }));
    });
    expect(mApi.post).toHaveBeenCalledWith('/admin/discord/register-metadata', {});
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });
});

const customer: CustomerDiscord = {
  is_partner: false,
  link: {
    discord_user_id: '500000000000000005',
    discord_username: 'Tester',
    linked_at: '2026-12-10T10:00:00Z',
    last_synced_at: null,
    last_error: null,
    synced: null,
  },
  current: { ocd: 2, vps: 1, dedicated: 0, sftp: 0, game_servers: 0, verified_customer: true, partner: false },
};

describe('CustomerDiscordCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mApi.get.mockResolvedValue(customer as never);
  });

  it('shows the link and current roles and toggles the partner flag', async () => {
    mApi.put.mockResolvedValue({ ...customer, is_partner: true, current: { ...customer.current, partner: true } } as never);
    render(<CustomerDiscordCard customerId="c1" canEdit />);
    expect(await screen.findByText('Tester')).toBeDefined();
    expect(screen.getByText('Verified Customer')).toBeDefined();
    expect(screen.getByText('OCD: 2')).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: 'Partner' }));
    });
    expect(mApi.put).toHaveBeenCalledWith('/admin/discord/customers/c1/partner', { is_partner: true });
    expect((screen.getByRole('switch', { name: 'Partner' }) as HTMLInputElement).checked).toBe(true);
  });

  it('is read-only without edit permission', async () => {
    render(<CustomerDiscordCard customerId="c1" canEdit={false} />);
    await screen.findByText('Tester');
    expect((screen.getByRole('switch', { name: 'Partner' }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Unlink/ })).toBeNull();
  });

  it('reports a Discord error after saving', async () => {
    mApi.put.mockResolvedValue({ ...customer, is_partner: true, link: { ...customer.link!, last_error: 'Not a member' } } as never);
    render(<CustomerDiscordCard customerId="c1" canEdit />);
    await screen.findByText('Tester');
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: 'Partner' }));
    });
    expect(toast.error).toHaveBeenCalledWith('Saved. Discord: Not a member');
  });
});
