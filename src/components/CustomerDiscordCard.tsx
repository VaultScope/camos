import { useCallback, useEffect, useState } from 'react';
import { Unlink } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from './Toast';

interface RoleState {
  ocd: number;
  vps: number;
  dedicated: number;
  sftp: number;
  game_servers: number;
  verified_customer: boolean;
  partner: boolean;
}

export interface CustomerDiscord {
  is_partner: boolean;
  link: {
    discord_user_id: string;
    discord_username: string;
    linked_at: string;
    last_synced_at: string | null;
    last_error: string | null;
    synced: RoleState | null;
  } | null;
  current: RoleState;
}

const COUNTS: [keyof RoleState, string][] = [
  ['ocd', 'OCD'],
  ['vps', 'VPS'],
  ['dedicated', 'Dedicated'],
  ['sftp', 'SFTP'],
  ['game_servers', 'Game'],
];

function isCustomerDiscord(d: unknown): d is CustomerDiscord {
  return Boolean(d && typeof d === 'object' && 'current' in d && (d as CustomerDiscord).current && typeof (d as CustomerDiscord).is_partner === 'boolean');
}

export function CustomerDiscordCard({ customerId, canEdit }: { customerId: string; canEdit: boolean }) {
  const toast = useToast();
  const [data, setData] = useState<CustomerDiscord | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api
      .get<CustomerDiscord>(`/admin/discord/customers/${customerId}`)
      .then((d) => setData(isCustomerDiscord(d) ? d : null))
      .catch(() => setData(null));
  }, [customerId]);
  useEffect(load, [load]);

  if (!data) return null;

  const setPartner = async (isPartner: boolean) => {
    setBusy(true);
    try {
      const next = await api.put<CustomerDiscord>(`/admin/discord/customers/${customerId}/partner`, { is_partner: isPartner });
      if (!isCustomerDiscord(next)) throw new Error('Unexpected response');
      setData(next);
      if (next.link?.last_error) toast.error(`Saved. Discord: ${next.link.last_error}`);
      else toast.success(isPartner ? 'Marked as partner' : 'Partner removed');
    } catch (err: any) {
      toast.error(err?.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    setBusy(true);
    try {
      const next = await api.delete<CustomerDiscord>(`/admin/discord/customers/${customerId}/link`);
      if (isCustomerDiscord(next)) setData(next);
      toast.success('Discord account unlinked');
    } catch (err: any) {
      toast.error(err?.message || 'Could not unlink');
    } finally {
      setBusy(false);
    }
  };

  const link = data.link;
  return (
    <div className="rounded-2xl border border-border bg-card shadow-xs p-5 mb-6" aria-label="Discord">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Discord</h3>
          {link ? (
            <p className="text-xs text-muted-foreground mt-0.5">
              Linked to <span className="font-mono text-foreground">{link.discord_username}</span> ({link.discord_user_id})
              {link.last_synced_at && <> · synced {new Date(link.last_synced_at).toLocaleString()}</>}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground mt-0.5">Not linked. Roles apply once the customer links Discord in their dashboard.</p>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <label className={`inline-flex items-center gap-2 text-xs font-medium ${canEdit ? 'cursor-pointer' : 'opacity-60'}`}>
            <input
              type="checkbox"
              role="switch"
              aria-label="Partner"
              checked={data.is_partner}
              disabled={!canEdit || busy}
              onChange={(e) => void setPartner(e.target.checked)}
              className="h-4 w-4 accent-foreground"
            />
            Partner
          </label>
          {link && canEdit && (
            <button
              type="button"
              onClick={unlink}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs border border-border hover:bg-muted cursor-pointer disabled:opacity-50"
            >
              <Unlink className="w-3.5 h-3.5" /> Unlink
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3 text-[11px]">
        {data.current.verified_customer && <span className="px-2 py-0.5 rounded-full border border-emerald-500/30 text-emerald-500">Verified Customer</span>}
        {data.current.partner && <span className="px-2 py-0.5 rounded-full border border-indigo-500/30 text-indigo-400">Partner</span>}
        {COUNTS.map(([k, label]) => (
          <span key={k} className="px-2 py-0.5 rounded-full border border-border text-muted-foreground">
            {label}: {String(data.current[k])}
          </span>
        ))}
      </div>
      {link?.last_error && <p className="text-xs text-amber-500 mt-2">Last Discord update failed: {link.last_error}</p>}
    </div>
  );
}

export default CustomerDiscordCard;
