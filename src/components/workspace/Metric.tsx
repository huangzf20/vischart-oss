type MetricProps = {
  color: string;
  label: string;
  value: number;
};

export function Metric({ color, label, value }: MetricProps) {
  return (
    <div className="metric">
      <span style={{ backgroundColor: color }} />
      <strong>{value}</strong>
      <small>{label}</small>
    </div>
  );
}
