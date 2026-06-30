import { BarChart3, Bot, ClipboardList, DatabaseZap, LayoutDashboard, LogOut, Users, WalletCards } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useGatewayStore } from '../store/gatewayStore';

const adminItems = [
  { label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
  { label: '模型管理', to: '/admin/models', icon: Bot },
  { label: '用户管理', to: '/admin/users', icon: Users },
  { label: '调用记录', to: '/admin/records', icon: ClipboardList },
  { label: '统计分析', to: '/admin/analytics', icon: BarChart3 },
];

const userItems = [
  { label: '用户使用台', to: '/user', icon: DatabaseZap },
  { label: '调用历史', to: '/user/records', icon: ClipboardList },
];

export default function Sidebar({ role }: { role: 'admin' | 'user' }) {
  const navigate = useNavigate();
  const logout = useGatewayStore((state) => state.logout);
  const items = role === 'admin' ? adminItems : userItems;

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-white/10 bg-slate-950/72 px-4 py-5 backdrop-blur-xl lg:block">
      <div className="mb-8 flex items-center gap-3 px-2">
        <div className="grid h-11 w-11 place-items-center rounded-lg bg-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/20">
          <WalletCards className="h-6 w-6" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-[0.18em] text-cyan-200">LLM GATEWAY</div>
          <div className="text-xs text-slate-500">AI 调用网关管理平台</div>
        </div>
      </div>

      <nav className="space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/admin' || item.to === '/user'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition',
                isActive
                  ? 'bg-cyan-300/14 text-cyan-100 ring-1 ring-cyan-300/20'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-100',
              )
            }
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="absolute bottom-5 left-4 right-4">
        <button
          className="btn-secondary w-full"
          onClick={() => {
            logout();
            navigate('/login');
          }}
        >
          <LogOut className="h-4 w-4" />
          退出登录
        </button>
      </div>
    </aside>
  );
}
