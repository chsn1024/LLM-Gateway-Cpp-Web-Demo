import { Activity, Bot, Coins, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';
import { useGatewayStore } from '../store/gatewayStore';
import { money } from '../utils/price';

export default function AdminDashboard() {
  const models = useGatewayStore((state) => state.models);
  const users = useGatewayStore((state) => state.users);
  const records = useGatewayStore((state) => state.records);
  const totalIncome = records.reduce((sum, record) => sum + record.cost, 0);
  const totalCalls = models.reduce((sum, model) => sum + model.callCount, 0);
  const chartData = models.map((model) => ({ name: model.name, calls: model.callCount }));
  const userRank = [...users].sort((a, b) => b.totalCost - a.totalCost).slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="系统总收入" value={money(totalIncome, 6)} hint="来自用户调用消费累计" icon={Coins} tone="cyan" />
        <StatCard title="总调用次数" value={totalCalls.toLocaleString()} hint="来自 SQLite 的累计成功调用" icon={Activity} tone="violet" />
        <StatCard title="活跃模型数" value={models.filter((model) => model.status === 'enabled').length} hint="可被用户设置和调用" icon={Bot} tone="emerald" />
        <StatCard title="用户数量" value={users.length} hint="普通/VIP/企业用户" icon={Users} tone="amber" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="panel p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-50">模型调用次数</h2>
              <p className="text-sm text-slate-500">观察不同模型的流量分布</p>
            </div>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.16)" />
                <XAxis dataKey="name" stroke="#94a3b8" />
                <YAxis stroke="#94a3b8" />
                <Tooltip contentStyle={{ background: '#101624', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8 }} />
                <Bar dataKey="calls" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="text-base font-semibold text-slate-50">用户消费排行</h2>
          <div className="mt-4 space-y-3">
            {userRank.map((user, index) => (
              <div key={user.username} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.035] p-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-8 w-8 place-items-center rounded-md bg-violet-400/12 text-sm font-semibold text-violet-100">{index + 1}</div>
                  <div>
                    <div className="text-sm font-medium text-slate-100">{user.username}</div>
                    <div className="text-xs text-slate-500">{user.level} · {user.callCount} 次调用</div>
                  </div>
                </div>
                <div className="text-sm font-semibold text-cyan-100">{money(user.totalCost, 6)}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel p-5">
        <h2 className="text-base font-semibold text-slate-50">最近调用记录</h2>
        <div className="mt-4 overflow-x-auto">
          {records.length === 0 ? (
            <EmptyState />
          ) : (
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="text-xs uppercase tracking-[0.16em] text-slate-500">
                <tr className="border-b border-white/10">
                  <th className="py-3">时间</th>
                  <th>用户</th>
                  <th>模型</th>
                  <th>Prompt</th>
                  <th>Token</th>
                  <th>费用</th>
                </tr>
              </thead>
              <tbody>
                {records.slice(0, 6).map((record) => (
                  <tr key={record.id} className="border-b border-white/5 text-slate-300">
                    <td className="py-3 text-slate-400">{record.time}</td>
                    <td>{record.username}</td>
                    <td>{record.modelName}</td>
                    <td className="max-w-md truncate">{record.prompt}</td>
                    <td>{record.totalTokens}</td>
                    <td className="font-medium text-cyan-100">{money(record.cost, 6)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
