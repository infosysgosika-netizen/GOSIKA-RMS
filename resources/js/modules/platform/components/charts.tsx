import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency, formatNumber } from '@/lib/utils'

export interface ChartDatum {
  label: string
  value: number
}

export interface DonutDatum {
  name: string
  value: number
  color?: string
}

const PIE_COLORS = ['#C91D24', '#F97316', '#FFD21A', '#2563EB', '#B7791F', '#7C3AED', '#C0392B']

const gridProps = {
  strokeDasharray: '3 3',
  stroke: '#E3E8E4',
  vertical: false,
} as const

function axisTick(value: number) {
  return formatNumber(value)
}

function compactAxis(value: number) {
  return formatNumber(value)
}

interface ChartProps {
  data: ChartDatum[]
  height?: number
  color?: string
  currency?: boolean
  valueLabel?: string
}

export function AreaTrendChart({
  data,
  height = 280,
  color = '#C91D24',
  currency = true,
  valueLabel = 'Revenue',
}: ChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="platform-area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.24} />
            <stop offset="95%" stopColor={color} stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={10} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(value: number) =>
            currency ? formatCurrency(value, 'NPR', { compact: true, decimals: 0 }) : compactAxis(value)
          }
        />
        <Tooltip
          formatter={(value) => [
            currency ? formatCurrency(Number(value)) : formatNumber(Number(value)),
            valueLabel,
          ]}
        />
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fill="url(#platform-area-fill)"
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, fill: '#fff' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function LineTrendChart({
  data,
  height = 260,
  color = '#C91D24',
  currency = false,
  valueLabel = 'Total',
}: ChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={10} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={56}
          tickFormatter={(value: number) =>
            currency ? formatCurrency(value, 'NPR', { compact: true, decimals: 0 }) : axisTick(value)
          }
        />
        <Tooltip
          formatter={(value) => [
            currency ? formatCurrency(Number(value)) : formatNumber(Number(value)),
            valueLabel,
          ]}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, fill: '#fff' }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function BarTrendChart({
  data,
  height = 260,
  color = '#F97316',
  currency = true,
  valueLabel = 'Revenue',
}: ChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={10} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(value: number) =>
            currency ? formatCurrency(value, 'NPR', { compact: true, decimals: 0 }) : axisTick(value)
          }
        />
        <Tooltip
          cursor={{ fill: 'rgba(23, 61, 50, 0.04)' }}
          formatter={(value) => [
            currency ? formatCurrency(Number(value)) : formatNumber(Number(value)),
            valueLabel,
          ]}
        />
        <Bar dataKey="value" fill={color} radius={[5, 5, 0, 0]} maxBarSize={44} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function DonutChart({ data, height = 260 }: { data: DonutDatum[]; height?: number }) {
  const total = data.reduce((sum, item) => sum + item.value, 0)

  if (total === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center text-center text-sm text-muted"
        style={{ height }}
      >
        <span className="flex h-20 w-20 items-center justify-center rounded-full border-[10px] border-line text-xs font-semibold text-muted">
          0
        </span>
        <p className="mt-4">No distribution data yet</p>
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="46%"
          innerRadius="56%"
          outerRadius="82%"
          paddingAngle={2}
          stroke="#fff"
          strokeWidth={2}
        >
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={entry.color ?? PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value, name) => [formatNumber(Number(value)), String(name)]}
        />
        <Legend
          verticalAlign="bottom"
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}
