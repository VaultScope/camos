import { useMemo, useState } from 'react';
import { Page } from '../components/Layout';
import { RotateCcw, XCircle, Search, Filter, ChevronDown, Layers } from 'lucide-react';
import { useApi } from '../lib/hooks';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import { ConfirmModal } from '../components/Modal';
import { HelpTooltip } from '../components/HelpTooltip';
import type { Job } from '../lib/types';

export default function JobQueue() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterApi, setFilterApi] = useState('all');
  const toast = useToast();

  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  const { data: jobs, loading, error, refetch } = useApi<Job[]>('/admin/jobs');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const apiOptions = useMemo(() => [...new Set((jobs || []).map(j => j.target_api).filter(Boolean))].sort(), [jobs]);

  const handleRetry = async (jobId: string) => {
    try {
      await api.post(`/admin/jobs/${jobId}/retry`);
      toast.success('Job scheduled for immediate retry');
      refetch();
      if (selectedJob?.id === jobId) {
        setSelectedJob(prev => prev ? { ...prev, status: 'queued', error: null } : null);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to retry job');
    }
  };

  const handleCancel = (jobId: string) => setCancelId(jobId);

  const confirmCancel = async () => {
    const jobId = cancelId;
    if (!jobId) return;
    setCancelling(true);
    try {
      await api.post(`/admin/jobs/${jobId}/cancel`);
      toast.success('Job cancelled');
      refetch();
      if (selectedJob?.id === jobId) {
        setSelectedJob(prev => prev ? { ...prev, status: 'cancelled' } : null);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to cancel job');
    } finally {
      setCancelling(false);
      setCancelId(null);
    }
  };

  const filteredJobs = (jobs || []).filter(j => {
    const matchesSearch =
      j.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      j.task.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || j.status.toLowerCase() === filterStatus.toLowerCase();
    const matchesApi = filterApi === 'all' || j.target_api === filterApi;

    return matchesSearch && matchesStatus && matchesApi;
  });

  return (
    <Page title="Provisioning & Automation Queue" requiredPermission="jobs.view">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 border-b border-border pb-5">
        <p className="text-sm text-muted-foreground">Provisioning and lifecycle jobs sent to provider APIs, newest first.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 mb-6 bg-card border border-border rounded-2xl p-3 shadow-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by job ID or task..." aria-label="Search jobs"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full rounded-xl bg-background border border-border pl-10 pr-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Filter className="w-3.5 h-3.5 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="w-full sm:w-auto rounded-xl bg-background border border-border pl-9 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 appearance-none cursor-pointer"
            >
              <option value="all">Any Status</option>
              <option value="queued">Queued</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <div className="relative">
            <Layers className="w-3.5 h-3.5 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={filterApi}
              onChange={e => setFilterApi(e.target.value)}
              className="w-full sm:w-auto rounded-xl bg-background border border-border pl-9 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 appearance-none cursor-pointer"
            >
              <option value="all">Any Target API</option>
              {apiOptions.map(a => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
          <span>Could not load jobs: {error}</span>
          <button type="button" onClick={refetch} className="text-xs underline cursor-pointer">Retry</button>
        </div>
      )}
      {loading && !jobs && <div className="p-8 text-center text-sm text-muted-foreground">Loading jobs...</div>}

      <ConfirmModal
        open={cancelId !== null}
        onClose={() => setCancelId(null)}
        onConfirm={confirmCancel}
        busy={cancelling}
        danger
        title="Cancel this job?"
        confirmLabel="Cancel job"
      >
        <p>The job stops and will not be retried. The service may stay half-provisioned until you retry or clean it up.</p>
      </ConfirmModal>

      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[820px] divide-y divide-border">
            <div className="p-4 bg-foreground/[0.03] text-xs font-medium uppercase tracking-wider grid grid-cols-7 text-muted-foreground items-center">
              <div className="flex items-center gap-1.5">
                <span>Job ID</span>
                <HelpTooltip
                  title="Job Identifier"
                  badge="UUID v7"
                  content="Time-ordered unique identifier for this background provisioning operation. Can be correlated directly with VaultScope-API logs."
                />
              </div>
              <div className="col-span-2 flex items-center gap-1.5">
                <span>Task Description</span>
                <HelpTooltip
                  title="Provisioning Operation"
                  content="The specific action requested from the upstream provider: 'create' (spin up VM/SFTP), 'delete' (tear down instance), 'power' (reboot/shutdown), or 'modify' (upgrade RAM/quota)."
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span>Target API</span>
                <HelpTooltip
                  title="Upstream Cloud Provider"
                  content="The infrastructure connector destination: 'hetzner_cloud' (VPS), 'reliablesite' (Dedicated Servers), or 'sftpgo' (Cloud Storage)."
                />
              </div>
              <div>Customer</div>
              <div className="flex items-center gap-1.5">
                <span>Status</span>
                <HelpTooltip
                  title="Job Lifecycle State"
                  content="'Queued' (waiting for runner), 'In Progress' (dispatched to upstream API), 'Completed' (success), or 'Failed' (exception with retry options)."
                />
              </div>
              <div className="text-right">Actions</div>
            </div>
            {filteredJobs.map((j, i) => (
              <div key={i} onClick={() => setSelectedJob(j)} className="p-4 text-sm grid grid-cols-7 items-start hover:bg-foreground/[0.025] transition-colors cursor-pointer">
                <div className="font-mono text-xs text-muted-foreground pt-1 truncate pr-2">{j.id}</div>
                <div className="col-span-2 flex flex-col pt-1 pr-4 min-w-0">
                  <span className="font-medium truncate">{j.task}</span>
                  {j.error && <span className="text-xs text-red-500 mt-1 truncate">{j.error}</span>}
                </div>
                <div className="text-xs text-muted-foreground pt-1">{j.target_api}</div>
                <div className="pt-1 truncate pr-2">{j.customer_id}</div>
                <div className="pt-1">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${j.status === 'completed' ? 'border-green-500/30 text-green-500 bg-green-500/10' : j.status === 'failed' ? 'border-red-500/30 text-red-500 bg-red-500/10' : 'border-yellow-500/30 text-yellow-500 bg-yellow-500/10'}`}>
                    {j.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-right flex gap-1.5 justify-end">
                  {j.status === 'failed' && (
                    <>
                      <button onClick={(e) => { e.stopPropagation(); handleRetry(j.id); }} className="p-1.5 rounded-xl border border-border hover:bg-foreground/5 text-muted-foreground cursor-pointer" title="Retry Job"><RotateCcw className="w-4 h-4" /></button>
                      <button onClick={(e) => { e.stopPropagation(); handleCancel(j.id); }} className="p-1.5 rounded-xl border border-red-500/30 hover:bg-red-500/10 text-red-500 cursor-pointer" title="Cancel Job"><XCircle className="w-4 h-4" /></button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {filteredJobs.length === 0 && (
              <div className="p-8 text-center text-muted-foreground text-sm">
                No jobs match your filters.
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedJob && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4 animate-ui-fade">
          <div className="bg-card rounded-2xl border border-border shadow-2xl p-5 sm:p-6 w-full max-w-3xl max-h-[90dvh] overflow-y-auto animate-ui-scale">
            <div className="flex justify-between items-start gap-3 mb-6">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-medium font-mono mb-1 truncate">{selectedJob.id}</h2>
                <div className="text-sm text-muted-foreground flex flex-wrap items-center gap-2">
                  <span>{selectedJob.task}</span>
                  <span>&bull;</span>
                  <span>{selectedJob.target_api}</span>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${selectedJob.status === 'completed' ? 'border-green-500/30 text-green-500 bg-green-500/10' : selectedJob.status === 'failed' ? 'border-red-500/30 text-red-500 bg-red-500/10' : 'border-yellow-500/30 text-yellow-500 bg-yellow-500/10'}`}>
                  {selectedJob.status.replace('_', ' ')}
                </span>
                <button onClick={() => setSelectedJob(null)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-foreground/5 cursor-pointer">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>

            {selectedJob.error && (
              <div className="mb-6 p-4 rounded-xl border border-red-500/30 bg-red-500/5">
                <h3 className="text-xs font-medium text-red-500 uppercase tracking-wider mb-2">Error Message</h3>
                <p className="text-sm text-foreground font-mono break-words">{selectedJob.error}</p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Request Payload</h3>
                <pre className="bg-foreground/5 p-4 rounded-xl border border-border text-xs font-mono overflow-auto whitespace-pre-wrap h-56 sm:h-64">
                  {JSON.stringify(selectedJob.request_payload, null, 2)}
                </pre>
              </div>
              <div>
                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Response Payload</h3>
                <pre className="bg-foreground/5 p-4 rounded-xl border border-border text-xs font-mono overflow-auto whitespace-pre-wrap h-56 sm:h-64">
                  {JSON.stringify(selectedJob.response_payload, null, 2) || 'No response received yet...'}
                </pre>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3 mt-6 border-t border-border pt-4">
              {selectedJob.status === 'failed' && (
                <>
                  <button onClick={() => handleRetry(selectedJob.id)} className="px-4 py-2 rounded-xl text-sm border border-border text-foreground hover:bg-foreground/5 flex items-center gap-2 cursor-pointer transition-colors">
                    <RotateCcw className="w-4 h-4" /> Retry Request
                  </button>
                  <button onClick={() => handleCancel(selectedJob.id)} className="px-4 py-2 rounded-xl text-sm border border-red-500/30 text-red-500 hover:bg-red-500/10 flex items-center gap-2 cursor-pointer transition-colors">
                    <XCircle className="w-4 h-4" /> Cancel Request
                  </button>
                </>
              )}
              <button onClick={() => setSelectedJob(null)} className="px-4 py-2 rounded-xl text-sm bg-foreground text-background font-medium hover:bg-foreground/90 transition-colors cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
