import { SearchX } from 'lucide-react';

export default function EmptyState({ title = '暂无数据', text = '调整筛选条件或创建一条新记录。' }) {
  return (
    <div className="grid place-items-center rounded-lg border border-dashed border-white/10 bg-white/[0.025] px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-lg bg-slate-800 text-slate-400">
        <SearchX className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-slate-200">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{text}</p>
    </div>
  );
}
