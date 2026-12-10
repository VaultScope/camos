import { Users, ShieldCheck, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAuthenticated, loginWithCredentials } from '../lib/auth';

const DEFAULT_MFA_ENROLLMENT_URL = 'https://vaultscope.de/dashboard/profile/mfa';

function resolveSafeMfaRedirectUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return `${DEFAULT_MFA_ENROLLMENT_URL}?from=camos`;
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'vaultscope.de' || parsed.hostname === 'www.vaultscope.de') &&
      !parsed.username &&
      !parsed.password &&
      /^\/(de\/)?dashboard\/profile\/mfa/.test(parsed.pathname)
    ) {
      parsed.searchParams.set('from', 'camos');
      return parsed.href;
    }
  } catch {
    // fall through to default
  }
  return `${DEFAULT_MFA_ENROLLMENT_URL}?from=camos`;
}

export default function Login() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaEnrollmentRedirectUrl, setMfaEnrollmentRedirectUrl] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

  useEffect(() => {
    if (isAuthenticated()) {
      navigate('/', { replace: true });
    }
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = totpCode.trim().replace(/[\s-]/g, '');
    if (mfaRequired && (!cleanedCode || (cleanedCode.length !== 6 && cleanedCode.length !== 20))) {
      setError('Please enter your 6-digit authenticator code or recovery code');
      return;
    }

    try {
      setError(null);
      if (mfaRequired) {
        await loginWithCredentials(email, password, totpCode);
      } else {
        await loginWithCredentials(email, password);
      }
      navigate('/', { replace: true });
    } catch (err: any) {
      if (err?.mfaEnrollmentRequired) {
        // Explain first; staff open the setup page themselves (in a new tab).
        setMfaEnrollmentRedirectUrl(resolveSafeMfaRedirectUrl(err?.redirectUrl));
        setPassword('');
        return;
      }
      if (err?.mfaRequired || err?.message === 'MFA_REQUIRED') {
        setMfaRequired(true);
        return;
      }
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  return (
    <div className="min-h-dvh bg-background flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full rounded-3xl border border-border bg-card shadow-xl p-6 sm:p-8 text-center flex flex-col items-center">
        <img
          src="/camos.png"
          alt="CAMOS Logo"
          className="w-24 h-24 sm:w-28 sm:h-28 object-contain mb-5 rounded-2xl"
          decoding="async"
        />
        <h1 className="text-xl font-semibold tracking-tight mb-2 text-foreground">
          {mfaEnrollmentRedirectUrl
            ? '2FA Setup Required'
            : mfaRequired
              ? 'Two-Factor Verification'
              : 'Admin Login'}
        </h1>
        <p className="text-sm text-muted-foreground mb-7">
          {mfaEnrollmentRedirectUrl
            ? 'Every CAMOS staff account needs two-factor authentication (2FA). It takes about two minutes, and you only do it once.'
            : mfaRequired
              ? 'Enter the 6-digit code from your authenticator app.'
              : 'Enter your credentials to access the admin portal.'}
        </p>

        {error && (
          <div className="w-full mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">
            {error}
          </div>
        )}

        {mfaEnrollmentRedirectUrl ? (
          <div className="w-full flex flex-col gap-4 text-left">
            <ol className="space-y-3 text-sm" aria-label="How to set up 2FA">
              {[
                <>Install an authenticator app on your phone if you don't have one (for example Google Authenticator, Microsoft Authenticator, 1Password or Bitwarden).</>,
                <>Open the 2FA page on vaultscope.de with the button below. It opens in a new tab, so these steps stay here. Sign in there with the <strong>same email and password</strong> you use for CAMOS.</>,
                <>Click <strong>Set up 2FA</strong>, scan the QR code with the app, and enter the 6-digit code it shows. Save the recovery codes somewhere safe.</>,
                <>Come back to this tab, click <strong>I've set up 2FA</strong>, and sign in. CAMOS will then ask for a code from the app each time.</>,
              ].map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-foreground/10 text-foreground text-xs font-semibold flex items-center justify-center">{i + 1}</span>
                  <span className="text-muted-foreground leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
            <a
              href={mfaEnrollmentRedirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background font-medium py-3 px-6 hover:bg-foreground/90 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              Open the 2FA setup page
            </a>
            <button
              type="button"
              onClick={() => setMfaEnrollmentRedirectUrl(null)}
              className="w-full rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-foreground/5 transition-colors cursor-pointer"
            >
              I've set up 2FA, sign in
            </button>
            <p className="text-xs text-muted-foreground text-center">Stuck? Ask an owner in the staff channel; they can check your account.</p>
          </div>
        ) : (
        <form onSubmit={handleLogin} className="w-full flex flex-col gap-3.5">
          {!mfaRequired ? (
            <>
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 transition-colors"
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-xl bg-background border border-border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 transition-colors"
              />
              <button
                type="submit"
                className="w-full mt-1 flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background font-medium py-3 px-6 hover:bg-foreground/90 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Sign in
              </button>
            </>
          ) : (
            <>
              <div className="text-left space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase">
                  6-Digit Authenticator or Recovery Code
                </label>
                <input
                  type="text"
                  maxLength={24}
                  autoFocus
                  placeholder="123456"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.toUpperCase().replace(/[^0-9A-F-]/g, ''))}
                  required
                  className="w-full rounded-xl bg-background border border-border px-3.5 py-3 text-center text-xl tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-foreground/15 focus:border-foreground/50 transition-colors"
                />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-border bg-foreground text-background font-medium py-3 px-6 hover:bg-foreground/90 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-5 h-5" />
                Verify & Continue
              </button>
              <button
                type="button"
                onClick={() => {
                  setMfaRequired(false);
                  setTotpCode('');
                }}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors mt-1 cursor-pointer"
              >
                Back to email & password
              </button>
            </>
          )}
        </form>
        )}
      </div>
    </div>
  );
}
