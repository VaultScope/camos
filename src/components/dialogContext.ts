import { createContext, useContext, type ReactNode } from 'react';

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** Text the user must type before Confirm unlocks (use for permanent deletes). */
  requireText?: string;
}

export interface PromptOptions {
  title: string;
  label: string;
  defaultValue?: string;
  confirmLabel?: string;
}

export interface DialogApi {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
}


export const DialogContext = createContext<DialogApi | null>(null);

const plainText = (opts: ConfirmOptions) =>
  [opts.title, typeof opts.message === 'string' ? opts.message : ''].filter(Boolean).join('\n\n');

/**
 * `const { confirm, prompt } = useDialog();` then `if (!(await confirm({ title: 'Delete?' }))) return;`.
 * Outside a DialogProvider (isolated unit tests) it falls back to the browser dialogs.
 */
export function useDialog(): DialogApi {
  const ctx = useContext(DialogContext);
  return (
    ctx ?? {
      confirm: async (opts) => window.confirm(plainText(opts)),
      prompt: async (opts) => window.prompt(opts.label, opts.defaultValue ?? ''),
    }
  );
}
