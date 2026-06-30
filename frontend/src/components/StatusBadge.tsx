import type { ModelStatus } from '../types';

export function StatusBadge({ status }: { status: ModelStatus }) {
  return (
    <span
      className={
        status === 'enabled'
          ? 'inline-flex rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-300/20'
          : 'inline-flex rounded-full bg-slate-500/10 px-2.5 py-1 text-xs font-semibold text-slate-300 ring-1 ring-slate-300/10'
      }
    >
      {status === 'enabled' ? '启用' : '停用'}
    </span>
  );
}
