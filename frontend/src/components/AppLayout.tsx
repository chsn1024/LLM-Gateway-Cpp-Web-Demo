import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Sidebar from './Sidebar';
import { useGatewayStore } from '../store/gatewayStore';

export default function AppLayout({ role }: { role: 'admin' | 'user' }) {
  const loadData = useGatewayStore((state) => state.loadData);

  useEffect(() => {
    const refresh = () => {
      if (!useGatewayStore.getState().loading) void loadData().catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [loadData]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.16),transparent_34%),radial-gradient(circle_at_top_right,rgba(139,92,246,0.14),transparent_28%),#080B12] text-slate-100">
      <Sidebar role={role} />
      <div className="min-h-screen lg:pl-72">
        <Header role={role} />
        <main className="mx-auto w-full max-w-[1540px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
