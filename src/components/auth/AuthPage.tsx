import type { Provider } from '@supabase/supabase-js';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import styles from './AuthPage.module.css';

type AuthPageProps = {
  message?: string;
  onBack?: () => void;
  pending?: boolean;
};

function GoogleMark() {
  return (
    <svg aria-hidden="true" className={styles.providerMark} viewBox="0 0 24 24">
      <path fill="#4285f4" d="M21.6 12.23c0-.71-.06-1.4-.2-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.34 2.98-7.36Z" />
      <path fill="#34a853" d="M12 22c2.7 0 4.97-.9 6.62-2.41l-3.24-2.51c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z" />
      <path fill="#fbbc05" d="M6.41 13.92A6.02 6.02 0 0 1 6.1 12c0-.67.12-1.32.31-1.92V7.49H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.51l3.34-2.59Z" />
      <path fill="#ea4335" d="M12 5.96c1.46 0 2.77.5 3.8 1.47l2.85-2.85C16.96 3 14.7 2 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z" />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg aria-hidden="true" className={styles.providerMark} viewBox="0 0 24 24">
      <path fill="currentColor" d="M16.72 12.97c.03 2.66 2.33 3.55 2.36 3.56-.02.06-.37 1.26-1.22 2.5-.74 1.07-1.5 2.14-2.72 2.16-1.2.02-1.59-.71-2.97-.71s-1.81.69-2.95.73c-1.18.04-2.08-1.18-2.82-2.25C4.9 16.8 3.76 12.84 5.3 10.16a4.37 4.37 0 0 1 3.68-2.24c1.15-.02 2.23.78 2.97.78.73 0 2.1-.97 3.54-.83.6.03 2.28.24 3.36 1.82-.09.06-2.01 1.17-2.13 3.28ZM14.62 6.55c.62-.75 1.04-1.8.92-2.84-.9.04-1.98.6-2.62 1.34-.57.66-1.07 1.72-.94 2.73 1 .08 2.02-.51 2.64-1.23Z" />
    </svg>
  );
}

export function AuthPage({ message, onBack, pending = false }: AuthPageProps) {
  const [providerLoading, setProviderLoading] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (provider: Provider) => {
    if (!supabase) {
      setError('Supabase configuration is missing. Add the public URL and publishable key in Vercel.');
      return;
    }

    setError(null);
    setProviderLoading(provider);
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        scopes: provider === 'google' ? 'email profile' : 'name email',
      },
    });

    if (signInError) {
      setError(signInError.message);
      setProviderLoading(null);
    }
  };

  const statusMessage = error ?? message;

  return (
    <main className={styles.page}>
      <section aria-labelledby="sign-in-title" className={styles.card}>
        <div className={styles.brandMark} aria-hidden="true"><span /><span /><span /><span /></div>
        <p className={styles.eyebrow}>VisChart</p>
        <h1 id="sign-in-title">{pending ? 'Completing sign in…' : 'Welcome back'}</h1>
        <p className={styles.description}>Sign in to save your charts, posters, and presentations to your workspace.</p>
        {pending ? <div className={styles.loading} aria-label="Signing in" /> : null}
        {!pending ? (
          <div className={styles.providers}>
            <button className={styles.providerButton} disabled={!isSupabaseConfigured || providerLoading !== null} onClick={() => signIn('google')} type="button">
              <GoogleMark />{providerLoading === 'google' ? 'Redirecting…' : 'Continue with Google'}
            </button>
            <button className={styles.providerButton} disabled={!isSupabaseConfigured || providerLoading !== null} onClick={() => signIn('apple')} type="button">
              <AppleMark />{providerLoading === 'apple' ? 'Redirecting…' : 'Continue with Apple'}
            </button>
          </div>
        ) : null}
        {statusMessage ? <p className={styles.message} role="alert">{statusMessage}</p> : null}
        {!isSupabaseConfigured ? <p className={styles.hint}>Authentication is unavailable until Supabase public environment variables are configured.</p> : null}
        <p className={styles.privacy}>We use your email to create and secure your workspace. Profile photos are optional.</p>
        {!pending && onBack ? (
          <button className={styles.backButton} onClick={onBack} type="button">
            <ArrowLeft size={14} />
            Go to home page
          </button>
        ) : null}
      </section>
    </main>
  );
}
