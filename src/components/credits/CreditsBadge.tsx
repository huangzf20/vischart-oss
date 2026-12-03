import { Coins } from 'lucide-react';
import { useCredits, type CreditCosts } from '../../lib/creditsStore';
import { CREDIT_COST_LABELS, CREDIT_COST_ORDER } from './creditLabels';
import styles from './CreditsBadge.module.css';

/**
 * Remaining AI credits, shown in the app and canvas topbars.
 * Must stay aligned with NEW_USER_CREDIT_GRANT / profiles.credits default (100).
 * Author: Mike
 */
function buildTooltip(balance: number, costs: CreditCosts | null): string {
  const header = `${balance} credit${balance === 1 ? '' : 's'} remaining`;
  if (!costs) {
    return header;
  }
  const lines = CREDIT_COST_ORDER.map((type) => `${CREDIT_COST_LABELS[type]}: ${costs[type]}`);
  return `${header}\n\nCost per action\n${lines.join('\n')}`;
}

type CreditsBadgeProps = {
  compact?: boolean;
};

export function CreditsBadge({ compact = false }: CreditsBadgeProps) {
  const { balance, costs } = useCredits();
  if (balance === null) return null;

  const formatted = new Intl.NumberFormat('en-US').format(balance);

  const className = [styles.badge, compact ? styles.compact : '', balance <= 0 ? styles.empty : '']
    .filter(Boolean)
    .join(' ');

  return (
    <span className={className} role="status" title={buildTooltip(balance, costs)}>
      <Coins aria-hidden="true" size={compact ? 14 : 15} />
      {formatted} credits
    </span>
  );
}
