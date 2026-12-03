import type { User } from '@supabase/supabase-js';
import { ArrowLeft, BarChart3, Map } from 'lucide-react';
import { AppTopbar } from '../components/navigation/AppTopbar';
import styles from './ChartsPage.module.css';

type ChartsPageProps = {
  onGoHome: () => void;
  onOpenCompose: () => void;
  onOpenProjects: () => void;
  user: User;
};

export function ChartsPage({
  onGoHome,
  onOpenCompose,
  onOpenProjects,
  user,
}: ChartsPageProps) {
  return (
    <div className={styles.page}>
      <AppTopbar
        activeItem="charts"
        onGoHome={onGoHome}
        onOpenCharts={() => undefined}
        onOpenCompose={onOpenCompose}
        onOpenProjects={onOpenProjects}
        user={user}
      />
      <main className={styles.content}>
        <div className={styles.icons} aria-hidden="true">
          <BarChart3 />
          <Map />
        </div>
        <p>Chart library</p>
        <h1>Charts that know when location matters.</h1>
        <span className={styles.badge}>Maps included</span>
        <strong>Coming soon</strong>
        <button onClick={onGoHome} type="button">
          <ArrowLeft size={16} />
          Back to home
        </button>
      </main>
    </div>
  );
}
