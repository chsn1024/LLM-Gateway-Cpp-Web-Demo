import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import { useGatewayStore } from '../store/gatewayStore';
import { money } from '../utils/price';

export default function Records({ mode }: { mode: 'admin' | 'user' }) {
  const session = useGatewayStore((state) => state.session);
  const models = useGatewayStore((state) => state.models);
  const records = useGatewayStore((state) => state.records);
  const [query, setQuery] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');

  const visible = useMemo(() => {
    return records.filter((record) => {
      if (mode === 'user' && record.username !== session?.username) return false;
      if (userFilter !== 'all' && record.username !== userFilter) return false;
      if (modelFilter !== 'all' && record.modelId !== modelFilter) return false;
      const haystack = `${record.username}${record.modelName}${record.prompt}${record.answer}`.toLowerCase();
      return haystack.includes(query.toLowerCase());
    });
  }, [records, mode, session?.username, userFilter, modelFilter, query]);

  const users = Array.from(new Set(records.map((record) => record.username)));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-slate-50">{mode === 'admin' ? '调用记录' : '我的调用历史'}</h2>
        <p className="mt-1 text-sm text-slate-500">查看 prompt、模型回答、token 消耗和费用明细。</p>
      </div>
      <section className="panel p-5">
        <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_180px_180px]">
          <div className="flex items-center gap-2 rounded-md border border-white/10 bg-slate-950/60 px-3">
            <Search className="h-4 w-4 text-slate-500" />
            <input className="w-full bg-transparent py-2 text-sm outline-none" placeholder="搜索用户、模型、prompt 或回答" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {mode === 'admin' && (
            <select className="field" value={userFilter} onChange={(event) => setUserFilter(event.target.value)}>
              <option value="all">全部用户</option>
              {users.map((user) => <option key={user} value={user}>{user}</option>)}
            </select>
          )}
          <select className="field" value={modelFilter} onChange={(event) => setModelFilter(event.target.value)}>
            <option value="all">全部模型</option>
            {models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}
          </select>
        </div>
        {visible.length === 0 ? (
          <EmptyState title="暂无调用记录" text="发送一次提问后，这里会出现完整的调用流水。" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="text-xs uppercase tracking-[0.16em] text-slate-500">
                <tr className="border-b border-white/10">
                  <th className="py-3">调用时间</th>
                  <th>用户</th>
                  <th>模型</th>
                  <th>Prompt</th>
                  <th>输入</th>
                  <th>输出</th>
                  <th>总 token</th>
                  <th>费用</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((record) => (
                  <tr key={record.id} className="border-b border-white/5 text-slate-300">
                    <td className="py-3 text-slate-400">{record.time}</td>
                    <td>{record.username}</td>
                    <td>{record.modelName}</td>
                    <td className="max-w-lg">
                      <div className="truncate text-slate-100">{record.prompt}</div>
                      <div className="mt-1 truncate text-xs text-slate-500">{record.answer}</div>
                    </td>
                    <td>{record.inputTokens}</td>
                    <td>{record.outputTokens}</td>
                    <td>{record.totalTokens}</td>
                    <td className="font-medium text-cyan-100">{money(record.cost, 6)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
