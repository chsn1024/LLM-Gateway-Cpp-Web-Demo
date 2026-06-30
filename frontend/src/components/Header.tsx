import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useGatewayStore } from '../store/gatewayStore';

export default function Header({ role }: { role: 'admin' | 'user' }) {
  const session = useGatewayStore((state) => state.session);
  const refreshData = useGatewayStore((state) => state.refreshData);

  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/62 px-4 py-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1540px] items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-slate-500">
            {role === 'admin' ? 'Admin Console' : 'User Workspace'}
          </div>
          <h1 className="mt-1 text-xl font-semibold text-slate-50">
            {role === 'admin' ? '大模型调用网关管理平台' : '大模型调用工作台'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn-secondary hidden sm:inline-flex" onClick={refreshData}>
            <RefreshCw className="h-4 w-4" />
            刷新数据
          </button>
          <div className="soft-panel flex items-center gap-3 px-3 py-2">
            <div className="grid h-8 w-8 place-items-center rounded-md bg-emerald-400/12 text-emerald-200">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="hidden text-sm sm:block">
              <div className="font-medium text-slate-100">{session?.username}</div>
              <div className="text-xs text-slate-500">{role === 'admin' ? '系统管理员' : '普通用户'}</div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
