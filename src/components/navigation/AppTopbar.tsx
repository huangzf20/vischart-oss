import type { User } from '@supabase/supabase-js';
import { UserRound } from 'lucide-react';
import { AccountMenu } from '../auth/AccountMenu';
import { CreditPricingButton } from '../credits/CreditPricingButton';
import styles from './AppTopbar.module.css';

type TopbarItem = 'charts' | 'compose' | 'projects';

type AppTopbarProps = {
  activeItem?: TopbarItem;
  onGoHome?: () => void;
  onOpenCharts?: () => void;
  onOpenCompose?: () => void;
  onOpenProjects?: () => void;
  onSignIn?: () => void;
  user: User | null;
};

export function AppTopbar({
  activeItem,
  onGoHome,
  onOpenCharts,
  onOpenCompose,
  onOpenProjects,
  onSignIn,
  user,
}: AppTopbarProps) {
  return (
    <header className={styles.topbar}>
      <button
        aria-label="Go to home"
        className={styles.brand}
        onClick={onGoHome}
        type="button"
      >
        <div className={styles.brandMark} aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className={styles.brandText}>
          <strong>
            <span className={styles.brandChart}>VisChart</span>
          </strong>
          <small>Turn Data into Stories</small>
        </div>
      </button>

      <nav aria-label="Primary" className={styles.nav}>
        <button
          className={
            activeItem === 'compose' ? `${styles.navLink} ${styles.active}` : styles.navLink
          }
          onClick={onOpenCompose}
          type="button"
        >
          Compose
        </button>
        <button
          className={
            activeItem === 'projects' ? `${styles.navLink} ${styles.active}` : styles.navLink
          }
          onClick={onOpenProjects}
          type="button"
        >
          Projects
        </button>
        {/* Charts entry temporarily hidden from global nav */}
        {false && (
          <div className={styles.navChartsWrap}>
            <button
              className={
                activeItem === 'charts' ? `${styles.navLink} ${styles.active}` : styles.navLink
              }
              onClick={onOpenCharts}
              type="button"
            >
              Charts
            </button>
          </div>
        )}
      </nav>

      <div className={styles.account}>
        <CreditPricingButton key={user?.id ?? 'signed-out'} compact onSignIn={onSignIn} signedIn={Boolean(user)} />
        {user ? (
          <>
            <AccountMenu key={user.id} user={user} />
          </>
        ) : (
          <button
            aria-label="Sign in"
            className={styles.signInTrigger}
            onClick={onSignIn}
            title="Sign in"
            type="button"
          >
            <UserRound size={17} />
          </button>
        )}
      </div>
    </header>
  );
}
