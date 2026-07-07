import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Bot, KeyRound, LockKeyhole, Sparkles, UserRound } from 'lucide-react';
import { useGatewayStore } from '../store/gatewayStore';

export default function Login() {
  const navigate = useNavigate();
  const session = useGatewayStore((state) => state.session);
  const login = useGatewayStore((state) => state.login);
  const [role, setRole] = useState<'admin' | 'user'>('admin');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');

  if (session) return <Navigate to={session.role === 'admin' ? '/admin' : '/user'} replace />;

  const fillDefaultAccount = (nextRole: 'admin' | 'user', nextUser: string) => {
    setRole(nextRole);
    setUsername(nextUser);
    setPassword('123456');
    setError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await login(username.trim(), password, role);
    if (!ok) {
      setError('账号、密码或角色不匹配，请检查后重试。');
      return;
    }
    navigate(role === 'admin' ? '/admin' : '/user');
  };

  return (
    <div className="min-h-screen overflow-hidden bg-[radial-gradient(circle_at_16%_16%,rgba(34,211,238,.22),transparent_30%),radial-gradient(circle_at_80%_18%,rgba(139,92,246,.2),transparent_26%),#080B12] text-slate-100">
      <main className="mx-auto grid min-h-screen max-w-7xl grid-cols-1 items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_.95fr]">
        <section>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/8 px-3 py-1 text-xs font-medium text-cyan-100">
            <Sparkles className="h-3.5 w-3.5" />
            LLM Gateway Console
          </div>
          <h1 className="mt-7 max-w-3xl text-5xl font-semibold leading-tight text-white">
            大模型调用网关管理平台
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-slate-400">
            我用 React、TypeScript 和 C++ Crow 实现的网关管理系统，用来完成模型调用、计费扣费、用户余额、模型状态和统计分析等核心流程。
          </p>
          <div className="mt-8 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              ['4+', '接入模型'],
              ['2 role', '角色工作台'],
              ['SQLite', 'C++ 后端持久化'],
            ].map(([value, label]) => (
              <div key={label} className="soft-panel p-4">
                <div className="text-2xl font-semibold text-cyan-100">{value}</div>
                <div className="mt-1 text-sm text-slate-500">{label}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-lg bg-cyan-300 text-slate-950">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-50">登录控制台</h2>
              <p className="text-sm text-slate-500">选择角色后进入对应工作台</p>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-950/70 p-1">
            {(['admin', 'user'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => fillDefaultAccount(item, item === 'admin' ? 'admin' : 'zhangsan')}
                className={`rounded-md px-4 py-2 text-sm font-semibold transition ${
                  role === item ? 'bg-cyan-300 text-slate-950' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                {item === 'admin' ? '管理员' : '普通用户'}
              </button>
            ))}
          </div>

          <form className="space-y-4" onSubmit={submit}>
            <label className="block">
              <span className="label">账号</span>
              <div className="mt-2 flex items-center gap-2 rounded-md border border-white/10 bg-slate-950/60 px-3 focus-within:border-cyan-300/70">
                <UserRound className="h-4 w-4 text-slate-500" />
                <input className="w-full bg-transparent py-2 text-sm outline-none" value={username} onChange={(event) => setUsername(event.target.value)} />
              </div>
            </label>
            <label className="block">
              <span className="label">密码</span>
              <div className="mt-2 flex items-center gap-2 rounded-md border border-white/10 bg-slate-950/60 px-3 focus-within:border-cyan-300/70">
                <LockKeyhole className="h-4 w-4 text-slate-500" />
                <input className="w-full bg-transparent py-2 text-sm outline-none" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </div>
            </label>
            {error && <div className="rounded-md border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>}
            <button className="btn-primary w-full" type="submit">
              进入平台
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 rounded-lg border border-white/10 bg-white/[0.035] p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-200">
              <KeyRound className="h-4 w-4 text-amber-200" />
              默认账号
            </div>
            <div className="grid gap-2 text-sm text-slate-400">
              <button className="text-left hover:text-cyan-100" onClick={() => fillDefaultAccount('admin', 'admin')}>管理员：admin / 123456</button>
              <button className="text-left hover:text-cyan-100" onClick={() => fillDefaultAccount('user', 'zhangsan')}>用户：zhangsan / 123456</button>
              <button className="text-left hover:text-cyan-100" onClick={() => fillDefaultAccount('user', 'lisi')}>用户：lisi / 123456</button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
