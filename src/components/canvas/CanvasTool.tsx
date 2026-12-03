import pageStyles from '../../pages/CanvasPage.module.css';

type CanvasToolProps = {
  active?: boolean;
  className?: string;
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  onClick?: () => void;
};

export function CanvasTool({
  active,
  className = pageStyles.canvasTool,
  icon: Icon,
  label,
  onClick,
}: CanvasToolProps) {
  return (
    <button
      className={active ? `${className} ${pageStyles.active}` : className}
      onClick={onClick}
    >
      <Icon size={18} />
      <span>{label}</span>
    </button>
  );
}
