import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useGatewayStore } from '../store/gatewayStore';
import { money } from '../utils/price';

const colors = ['#22d3ee', '#8b5cf6', '#34d399', '#f59e0b', '#fb7185'];

export default function Analytics() {
  const models = useGatewayStore((state) => state.models);
  const users = useGatewayStore((state) => state.users);
  const records = useGatewayStore((state) => state.records);

  const dailyIncome = records.reduce<Record<string, number>>((map, record) => {
    const day = record.time.slice(0, 10);
    map[day] = (map[day] || 0) + record.cost;
    return map;
  }, {});
  const incomeData = Object.entries(dailyIncome)
    .sort(([dayA], [dayB]) => dayA.localeCompare(dayB))
    .map(([day, income]) => ({ day: day.slice(5), fullDay: day, income: Number(income.toFixed(6)) }));
  const modelCalls = models.map((model) => ({ name: model.name, calls: model.callCount }));
  const userCosts = [...users]
    .sort((a, b) => b.totalCost - a.totalCost)
    .map((user) => ({ name: user.username, cost: Number(user.totalCost.toFixed(6)) }));
  const modelIncome = models.map((model) => ({
    name: model.name,
    value: records.filter((record) => record.modelId === model.id).reduce((sum, record) => sum + record.cost, 0),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-slate-50">统计分析</h2>
        <p className="mt-1 text-sm text-slate-500">分析收入趋势、模型调用、用户消费和模型收入占比。</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartPanel title="系统收入趋势">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={incomeData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.16)" />
              <XAxis dataKey="day" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip
                formatter={(value) => money(Number(value), 6)}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDay ?? ''}
                contentStyle={{ background: '#101624', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8 }}
              />
              <Line dataKey="income" stroke="#22d3ee" strokeWidth={3} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="模型调用次数柱状图">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={modelCalls}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.16)" />
              <XAxis dataKey="name" stroke="#94a3b8" />
              <YAxis stroke="#94a3b8" />
              <Tooltip contentStyle={{ background: '#101624', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8 }} />
              <Bar dataKey="calls" radius={[6, 6, 0, 0]} fill="#8b5cf6" />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="用户消费排行">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={userCosts} layout="vertical" margin={{ left: 24 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.16)" />
              <XAxis type="number" stroke="#94a3b8" tickFormatter={(value) => Number(value).toFixed(6)} />
              <YAxis dataKey="name" type="category" stroke="#94a3b8" />
              <Tooltip formatter={(value) => money(Number(value), 6)} contentStyle={{ background: '#101624', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8 }} />
              <Bar dataKey="cost" fill="#34d399" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartPanel>
        <ChartPanel title="模型收入占比">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={modelIncome} dataKey="value" nameKey="name" innerRadius={64} outerRadius={112} paddingAngle={4}>
                {modelIncome.map((entry, index) => <Cell key={entry.name} fill={colors[index % colors.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: '#101624', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartPanel>
      </div>
    </div>
  );
}

function ChartPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <h3 className="mb-4 text-base font-semibold text-slate-50">{title}</h3>
      <div className="h-80">{children}</div>
    </section>
  );
}
