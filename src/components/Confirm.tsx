import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { DialogContext, type ConfirmOptions, type DialogApi, type PromptOptions } from './dialogContext';
import { ConfirmModal, Modal } from './Modal';

type Pending =
  | { kind: 'confirm'; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: 'prompt'; opts: PromptOptions; resolve: (v: string | null) => void };

/** Promise-based replacements for window.confirm / window.prompt, rendered as CAMOS dialogs. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [value, setValue] = useState('');
  const pendingRef = useRef<Pending | null>(null);
  const inputId = useId();

  const open = useCallback((p: Pending) => {
    // A second dialog while one is open answers the first with "cancel".
    const prev = pendingRef.current;
    if (prev?.kind === 'confirm') prev.resolve(false);
    else if (prev) prev.resolve(null);
    pendingRef.current = p;
    setPending(p);
  }, []);

  const settle = useCallback((result: boolean | string | null) => {
    const p = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (!p) return;
    if (p.kind === 'confirm') p.resolve(result === true);
    else p.resolve(typeof result === 'string' ? result : null);
  }, []);

  const [api] = useState<DialogApi>(() => ({
    confirm: (opts) => new Promise<boolean>((resolve) => open({ kind: 'confirm', opts, resolve })),
    prompt: (opts) =>
      new Promise<string | null>((resolve) => {
        setValue(opts.defaultValue ?? '');
        open({ kind: 'prompt', opts, resolve });
      }),
  }));

  return (
    <DialogContext.Provider value={api}>
      {children}
      <ConfirmModal
        open={pending?.kind === 'confirm'}
        onClose={() => settle(false)}
        onConfirm={() => settle(true)}
        title={pending?.kind === 'confirm' ? pending.opts.title : ''}
        confirmLabel={pending?.kind === 'confirm' ? pending.opts.confirmLabel ?? 'Confirm' : 'Confirm'}
        danger={pending?.kind === 'confirm' && Boolean(pending.opts.danger)}
        requireText={pending?.kind === 'confirm' ? pending.opts.requireText : undefined}
      >
        {pending?.kind === 'confirm' && pending.opts.message ? <div>{pending.opts.message}</div> : null}
      </ConfirmModal>
      <Modal
        open={pending?.kind === 'prompt'}
        onClose={() => settle(null)}
        size="sm"
        title={pending?.kind === 'prompt' ? pending.opts.title : ''}
        footer={
          <>
            <button
              type="button"
              onClick={() => settle(null)}
              className="px-4 py-2 rounded-xl text-sm border border-border hover:bg-foreground/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={inputId + '-form'}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-foreground text-background hover:bg-foreground/90 cursor-pointer"
            >
              {pending?.kind === 'prompt' ? pending.opts.confirmLabel ?? 'OK' : 'OK'}
            </button>
          </>
        }
      >
        {pending?.kind === 'prompt' && (
          <form
            id={inputId + '-form'}
            onSubmit={(e) => {
              e.preventDefault();
              settle(value);
            }}
          >
            <label htmlFor={inputId} className="block text-sm font-medium mb-1.5">
              {pending.opts.label}
            </label>
            <input
              id={inputId}
              data-autofocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15"
            />
          </form>
        )}
      </Modal>
    </DialogContext.Provider>
  );
}
