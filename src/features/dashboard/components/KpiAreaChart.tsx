import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import type { KpiPoint } from '../hooks/kpiCards';

interface DotProps {
  cx?: number;
  cy?: number;
  index?: number;
}

/**
 * Aire « gris-blanc » des cartes KPI : dégradé vers le transparent, points sur les
 * extrêmes locaux et étiquette de valeur flottante au-dessus du dernier point.
 */
export function KpiAreaChart({
  points,
  format,
  height = 112,
}: {
  points: KpiPoint[];
  format: (v: number) => string;
  height?: number;
}) {
  const id = useId().replace(/:/g, '');
  const last = points.length - 1;
  const values = points.map((p) => p.value);
  const isMarked = (i: number) => {
    if (i === last) return true;
    if (i === 0) return false;
    const v = values[i]!;
    const prev = values[i - 1]!;
    const next = values[i + 1] ?? v;
    return (v > prev && v >= next) || (v < prev && v <= next);
  };

  if (points.length < 2) return <div style={{ height }} aria-hidden />;

  const renderDot = ({ cx, cy, index }: DotProps) => {
    const key = `dot-${index}`;
    if (cx === undefined || cy === undefined || index === undefined || !isMarked(index))
      return <g key={key} />;
    if (index !== last)
      return (
        <circle key={key} cx={cx} cy={cy} r={2.5} fill="hsl(var(--foreground))" opacity={0.75} />
      );
    const text = format(values[index]!);
    const w = Math.max(34, text.length * 5.6 + 12);
    // Étiquette à gauche du point pour ne pas sortir de la carte.
    const x = Math.max(4, cx - w - 6);
    const y = Math.max(2, cy - 26);
    return (
      <g key={key}>
        <circle cx={cx} cy={cy} r={6} fill="hsl(var(--foreground))" opacity={0.15} />
        <circle cx={cx} cy={cy} r={3} fill="hsl(var(--foreground))" />
        <rect
          x={x}
          y={y}
          width={w}
          height={18}
          rx={9}
          fill="hsl(var(--background))"
          fillOpacity={0.85}
          stroke="hsl(var(--foreground))"
          strokeOpacity={0.12}
        />
        <text
          x={x + w / 2}
          y={y + 12.5}
          textAnchor="middle"
          fontSize={10}
          fontWeight={600}
          fill="hsl(var(--foreground))"
        >
          {text}
        </text>
      </g>
    );
  };

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 30, right: 14, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`kpi-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity={0.24} />
              <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Tooltip
            cursor={{ stroke: 'hsl(var(--foreground))', strokeOpacity: 0.2 }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as KpiPoint | undefined;
              if (!active || !p) return null;
              return (
                <div className="rounded-control border border-border bg-popover px-2.5 py-1.5 text-xs shadow-soft">
                  <div className="text-muted-foreground">{p.label}</div>
                  <div className="num font-semibold">{format(p.value)}</div>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="hsl(var(--foreground))"
            strokeOpacity={0.7}
            strokeWidth={1.5}
            fill={`url(#kpi-${id})`}
            dot={renderDot}
            activeDot={{ r: 4, fill: 'hsl(var(--foreground))', stroke: 'none' }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
