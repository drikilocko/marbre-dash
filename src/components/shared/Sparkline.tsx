import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';

/** Mini-graphe sans axes. `tone` = jeton de couleur du design system. */
export function Sparkline({
  data,
  tone = 'primary',
  height = 40,
}: {
  data: number[];
  tone?: 'primary' | 'success' | 'danger' | 'warning' | 'info';
  height?: number;
}) {
  const id = useId().replace(/:/g, '');
  const color = `hsl(var(--${tone}))`;
  const points = data.map((v, i) => ({ i, v }));
  if (points.length < 2) return <div style={{ height }} />;
  return (
    <div style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
          <defs>
            <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.75}
            fill={`url(#sp-${id})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
