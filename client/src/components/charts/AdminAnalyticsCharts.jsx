import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, HeartPulse } from 'lucide-react';
import { EmptyState } from '../common/EmptyState.jsx';
import { formatCategory } from '../../utils/formatters.js';

export function MonthlyTrendsChart({ trends = [] }) {
  if (!trends || trends.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No monthly trend data yet"
        description="Aggregated monthly support counts will appear once cases are recorded."
      />
    );
  }

  const visibleData = trends.map((t) => ({
    month: t.month,
    totalCases: t.suppressed ? 0 : t.totalCases ?? 0,
    resolvedCases: t.suppressed || t.resolvedCases === null ? 0 : t.resolvedCases,
    suppressed: t.suppressed,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={visibleData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E4DDFF" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 12, fill: '#64748B' }}
            axisLine={{ stroke: '#E4DDFF' }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 12, fill: '#64748B' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: '14px',
              border: '1px solid #E4DDFF',
              fontSize: '12px',
            }}
            formatter={(value, name, item) =>
              item?.payload?.suppressed ? ['Suppressed (< 5)', name] : [value, name]
            }
          />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
          <Bar dataKey="totalCases" name="Total Cases" fill="#774EF2" radius={[6, 6, 0, 0]} />
          <Bar dataKey="resolvedCases" name="Resolved" fill="#4D8BFF" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDistributionChart({ categories = [] }) {
  const unsuppressed = categories.filter((c) => !c.suppressed && (c.count ?? 0) > 0);

  if (categories.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No category distribution yet"
        description="Support categories appear once campus cases are submitted."
      />
    );
  }

  if (unsuppressed.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="All category counts currently suppressed"
        description="Small groups (< 5 cases) are masked to protect student anonymity."
      />
    );
  }

  const data = unsuppressed.map((c) => ({
    name: formatCategory(c.category),
    count: c.count,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 20, left: 24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E4DDFF" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fontSize: 12, fill: '#64748B' }}
            axisLine={{ stroke: '#E4DDFF' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={130}
            tick={{ fontSize: 11, fill: '#475569' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: '14px',
              border: '1px solid #E4DDFF',
              fontSize: '12px',
            }}
          />
          <Bar dataKey="count" name="Cases" fill="#8F6DFF" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AggregateWellbeingChart({ trends = [] }) {
  const visible = trends.filter((t) => !t.suppressed && t.avgMood !== null);

  if (trends.length === 0) {
    return (
      <EmptyState
        icon={HeartPulse}
        title="No aggregate check-in trends yet"
        description="Aggregate campus mood and stress averages appear once check-ins are logged."
      />
    );
  }

  if (visible.length === 0) {
    return (
      <EmptyState
        icon={HeartPulse}
        title="Aggregate wellbeing series suppressed (< 5 students)"
        description="Monthly wellbeing averages require at least 5 participating students to prevent individual identification."
      />
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={visible} margin={{ top: 10, right: 16, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E4DDFF" vertical={false} />
          <XAxis
            dataKey="month"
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
              fontSize: '12px',
            }}
          />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
          <Area
            type="monotone"
            dataKey="avgMood"
            name="Campus Avg Mood"
            stroke="#774EF2"
            fill="#EDE9FE"
            strokeWidth={2.5}
          />
          <Area
            type="monotone"
            dataKey="avgStress"
            name="Campus Avg Stress"
            stroke="#4D8BFF"
            fill="#E5F0FF"
            strokeWidth={2.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
