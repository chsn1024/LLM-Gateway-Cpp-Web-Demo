import type { LucideIcon } from 'lucide-react';

export default function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  tone = 'cyan',
}: {
  title: string;
  value: string | number;
  hint: string;
  icon: LucideIcon;
  tone?: 'cyan' | 'violet' | 'emerald' | 'amber';
}) {
  const tones = {
    cyan: 'bg-cyan-400/12 text-cyan-200',
    violet: 'bg-violet-400/12 text-violet-200',
    emerald: 'bg-emerald-400/12 text-emerald-200',
    amber: 'bg-amber-400/12 text-amber-200',
  };

  return (
    <div className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">{title}</p>
          <div className="mt-3 text-2xl font-semibold text-slate-50">{value}</div>
          <p className="mt-2 text-xs text-slate-500">{hint}</p>
        </div>
        <div className={`grid h-11 w-11 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
