import { ChevronRight } from 'lucide-react';

type SectionHeaderProps = {
  action?: string;
  icon: React.ComponentType<{ size?: number }>;
  title: string;
};

export function SectionHeader({ action, icon: Icon, title }: SectionHeaderProps) {
  return (
    <div className="section-header">
      <div>
        <Icon size={18} />
        <h2>{title}</h2>
      </div>
      {action ? (
        <button>
          {action}
          <ChevronRight size={16} />
        </button>
      ) : null}
    </div>
  );
}
