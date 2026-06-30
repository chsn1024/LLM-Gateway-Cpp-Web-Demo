import { FormEvent, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../components/Modal';
import { useGatewayStore } from '../store/gatewayStore';
import { money } from '../utils/price';
import type { NormalUser } from '../types';

const levels: NormalUser['level'][] = ['普通用户', 'VIP用户', '企业用户'];

export default function UserManagement() {
  const users = useGatewayStore((state) => state.users);
  const models = useGatewayStore((state) => state.models);
  const addUser = useGatewayStore((state) => state.addUser);
  const deleteUser = useGatewayStore((state) => state.deleteUser);
  const updateUserLevel = useGatewayStore((state) => state.updateUserLevel);
  const rechargeUser = useGatewayStore((state) => state.rechargeUser);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ username: '', password: '123456', level: '普通用户' as NormalUser['level'], balance: 100, defaultModelId: models.find((m) => m.status === 'enabled')?.id ?? '' });
  const [error, setError] = useState('');

  const recharge = async (username: string) => {
    const raw = window.prompt('充值金额', '50');
    if (raw === null) return;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('充值金额必须大于 0');
      return;
    }
    try {
      await rechargeUser(username, amount);
      setError(`${username} 充值成功`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '充值失败');
    }
  };

  const removeUser = async (username: string) => {
    if (!window.confirm(`确认删除用户 ${username}？历史调用记录将保留。`)) return;
    try {
      await deleteUser(username);
      setError('用户已删除');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除用户失败');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.username.trim() || !draft.password.trim() || !draft.defaultModelId || draft.balance < 0) {
      setError('请填写完整、合法的用户信息');
      return;
    }
    const ok = await addUser({ ...draft, username: draft.username.trim() });
    if (!ok) {
      setError('新增失败，请检查用户名、等级、余额和默认模型');
      return;
    }
    setOpen(false);
    setError('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-semibold text-slate-50">用户管理</h2>
          <p className="mt-1 text-sm text-slate-500">管理用户等级、余额、默认模型和消费情况。</p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />新增用户</button>
      </div>

      <section className="panel overflow-hidden p-5">
        {error && <div className="mb-4 rounded-md border border-cyan-300/25 bg-cyan-400/10 px-3 py-2 text-sm text-cyan-100">{error}</div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.16em] text-slate-500">
              <tr className="border-b border-white/10">
                <th className="py-3">用户名</th>
                <th>等级</th>
                <th>余额</th>
                <th>默认模型</th>
                <th>调用次数</th>
                <th>总消费</th>
                <th className="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const model = models.find((item) => item.id === user.defaultModelId);
                return (
                  <tr key={user.username} className="border-b border-white/5 text-slate-300">
                    <td className="py-3 font-medium text-slate-100">{user.username}</td>
                    <td>
                      <select className="field max-w-32" value={user.level} onChange={(event) => void updateUserLevel(user.username, event.target.value as NormalUser['level']).catch((reason) => setError(reason instanceof Error ? reason.message : '等级修改失败'))}>
                        {levels.map((level) => <option key={level}>{level}</option>)}
                      </select>
                    </td>
                    <td>{money(user.balance, 6)}</td>
                    <td>{model?.name ?? '未设置'}</td>
                    <td>{user.callCount}</td>
                    <td className="font-medium text-cyan-100">{money(user.totalCost, 6)}</td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <button className="btn-secondary px-3" onClick={() => void recharge(user.username)}>充值</button>
                        <button className="btn-danger" onClick={() => void removeUser(user.username)}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={open} title="新增用户" onClose={() => setOpen(false)}>
        <form className="grid gap-4" onSubmit={submit}>
          <label><span className="label">用户名</span><input className="field mt-2" value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} /></label>
          <label><span className="label">密码</span><input className="field mt-2" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} /></label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label><span className="label">等级</span><select className="field mt-2" value={draft.level} onChange={(e) => setDraft({ ...draft, level: e.target.value as NormalUser['level'] })}>{levels.map((level) => <option key={level}>{level}</option>)}</select></label>
            <label><span className="label">余额</span><input className="field mt-2" type="number" value={draft.balance} onChange={(e) => setDraft({ ...draft, balance: Number(e.target.value) })} /></label>
            <label><span className="label">默认模型</span><select className="field mt-2" value={draft.defaultModelId} onChange={(e) => setDraft({ ...draft, defaultModelId: e.target.value })}>{models.filter((m) => m.status === 'enabled').map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
          </div>
          {error && <div className="rounded-md border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{error}</div>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>取消</button>
            <button className="btn-primary">保存用户</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
