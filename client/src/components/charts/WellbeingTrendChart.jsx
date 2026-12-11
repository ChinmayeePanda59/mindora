import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { EmptyState } from '../common/EmptyState.jsx';

export function WellbeingTrendChart({ series = [] }) {
  if (!series || series.length === 0) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="No trend data yet"
        description="Submit your first daily wellbeing check-in to start charting your personal mood and stress patterns."
      />
    );
  }

  const chartData = series.map((item) => ({
    date: item.date?.slice(5) || item.date,
    fullDate: item.date,
    mood: item.moodScore,
    stress: item.stressScore,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="mindoraMoodGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#774EF2" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#774EF2" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="mindoraStressGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#4D8BFF" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#4D8BFF" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E4DDFF" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 12, fill: '#64748B' }}
            axisLine={{ stroke: '#E4DDFF' }}
            tickLine={false}
          />
          <YAxis
            domain={[1, 10]}
            ticks={[1, 3, 5, 7, 10]}
            tick={{ fontSize: 12, fill: '#64748B' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: '14px',
              border: '1px solid #E4DDFF',
              boxShadow: '0 8px 24px -6px rgba(100, 56, 217, 0.14)',
              fontSize: '12px',
            }}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ''}
          />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
          <Area
            type="monotone"
            dataKey="mood"
            name="Mood (1-10)"
            stroke="#774EF2"
            strokeWidth={2.5}
            fill="url(#mindoraMoodGrad)"
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="stress"
            name="Stress (1-10)"
            stroke="#4D8BFF"
            strokeWidth={2.5}
            fill="url(#mindoraStressGrad)"
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
