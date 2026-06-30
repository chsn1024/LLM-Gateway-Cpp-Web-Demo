import { Navigate, Route, Routes } from 'react-router-dom';
import { useEffect, type ReactElement } from 'react';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import UserDashboard from './pages/UserDashboard';
import ModelManagement from './pages/ModelManagement';
import UserManagement from './pages/UserManagement';
import Records from './pages/Records';
import Analytics from './pages/Analytics';
import { useGatewayStore } from './store/gatewayStore';
import AppLayout from './components/AppLayout';

function RequireRole({ role, children }: { role: 'admin' | 'user'; children: ReactElement }) {
  const session = useGatewayStore((state) => state.session);
  const dataLoaded = useGatewayStore((state) => state.dataLoaded);
  const loading = useGatewayStore((state) => state.loading);
  const loadError = useGatewayStore((state) => state.loadError);
  const loadData = useGatewayStore((state) => state.loadData);

  useEffect(() => {
    if (session && !dataLoaded && !loading && !loadError) {
      void loadData().catch(() => undefined);
    }
  }, [dataLoaded, loadData, loadError, loading, session]);

  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== role) return <Navigate to={session.role === 'admin' ? '/admin' : '/user'} replace />;
  if (loadError) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 px-6 text-slate-100">
        <div className="panel max-w-md p-6 text-center">
          <h1 className="text-lg font-semibold">无法连接 C++ 后端</h1>
          <p className="mt-2 text-sm text-slate-400">{loadError}</p>
          <button className="btn-primary mt-5" onClick={() => void loadData().catch(() => undefined)}>
            重新加载
          </button>
        </div>
      </div>
    );
  }
  if (!dataLoaded) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-950 text-sm text-slate-400">
        正在加载网关数据...
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route
        path="/admin"
        element={
          <RequireRole role="admin">
            <AppLayout role="admin" />
          </RequireRole>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="models" element={<ModelManagement />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="records" element={<Records mode="admin" />} />
        <Route path="analytics" element={<Analytics />} />
      </Route>
      <Route
        path="/user"
        element={
          <RequireRole role="user">
            <AppLayout role="user" />
          </RequireRole>
        }
      >
        <Route index element={<UserDashboard />} />
        <Route path="records" element={<Records mode="user" />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
