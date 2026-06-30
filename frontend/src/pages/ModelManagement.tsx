import { FormEvent, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import Modal from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import { useGatewayStore } from '../store/gatewayStore';
import { tokenPrice } from '../utils/price';

export default function ModelManagement() {
  const models = useGatewayStore((state) => state.models);
  const addModel = useGatewayStore((state) => state.addModel);
  const updateModelPrice = useGatewayStore((state) => state.updateModelPrice);
  const toggleModelStatus = useGatewayStore((state) => state.toggleModelStatus);
  const deleteModel = useGatewayStore((state) => state.deleteModel);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState({ name: '', provider: '', type: '文本模型', inputPrice: 0.000001, outputPrice: 0.000002, priority: 80 });

  const filtered = useMemo(
    () => models.filter((model) => `${model.name}${model.provider}${model.type}`.toLowerCase().includes(query.toLowerCase())),
    [models, query],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.provider.trim() || !draft.type.trim() || draft.inputPrice < 0 || draft.outputPrice < 0) return;
    try {
      await addModel({
        ...draft,
        name: draft.name.trim(),
        provider: draft.provider.trim(),
        type: draft.type.trim(),
      });
      setDraft({ name: '', provider: '', type: '文本模型', inputPrice: 0.000001, outputPrice: 0.000002, priority: 80 });
      setOpen(false);
      setNotice('模型添加成功');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '模型添加失败');
    }
  };

  const changePrice = async (modelId: string, currentInput: number, currentOutput: number) => {
    const inputRaw = window.prompt('输入 token 单价', String(currentInput));
    if (inputRaw === null) return;
    const outputRaw = window.prompt('输出 token 单价', String(currentOutput));
    if (outputRaw === null) return;
    const inputPrice = Number(inputRaw);
    const outputPrice = Number(outputRaw);
    if (!Number.isFinite(inputPrice) || !Number.isFinite(outputPrice) || inputPrice < 0 || outputPrice < 0) {
      setNotice('请输入合法的非负价格');
      return;
    }
    try {
      await updateModelPrice(modelId, inputPrice, outputPrice);
      setNotice('模型价格更新成功');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '价格更新失败');
    }
  };

  const removeModel = async (modelId: string, name: string) => {
    if (!window.confirm(`确认删除模型 ${name}？使用它的用户将需要重新选择默认模型。`)) return;
    try {
      await deleteModel(modelId);
      setNotice('模型已删除');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '模型删除失败');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-semibold text-slate-50">模型管理</h2>
          <p className="mt-1 text-sm text-slate-500">维护模型价格、状态、优先级和调用次数。</p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          增加模型
        </button>
      </div>

      <section className="panel p-5">
        {notice && <div className="mb-4 rounded-md border border-cyan-300/25 bg-cyan-400/10 px-3 py-2 text-sm text-cyan-100">{notice}</div>}
        <div className="mb-4 flex items-center gap-3">
          <div className="flex max-w-md flex-1 items-center gap-2 rounded-md border border-white/10 bg-slate-950/60 px-3">
            <Search className="h-4 w-4 text-slate-500" />
            <input className="w-full bg-transparent py-2 text-sm outline-none" placeholder="搜索模型、服务商或类型" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="没有匹配模型" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="text-xs uppercase tracking-[0.16em] text-slate-500">
                <tr className="border-b border-white/10">
                  <th className="py-3">模型编号</th>
                  <th>模型名称</th>
                  <th>服务商</th>
                  <th>类型</th>
                  <th>输入单价</th>
                  <th>输出单价</th>
                  <th>状态</th>
                  <th>优先级</th>
                  <th>调用次数</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((model) => (
                  <tr key={model.id} className="border-b border-white/5 text-slate-300">
                    <td className="py-3 font-mono text-xs text-slate-500">{model.id}</td>
                    <td className="font-medium text-slate-100">{model.name}</td>
                    <td>{model.provider}</td>
                    <td>{model.type}</td>
                    <td>{tokenPrice(model.inputPrice)}</td>
                    <td>{tokenPrice(model.outputPrice)}</td>
                    <td><StatusBadge status={model.status} /></td>
                    <td>{model.priority}</td>
                    <td>{model.callCount.toLocaleString()}</td>
                    <td>
                      <div className="flex justify-end gap-2">
                        <button
                          className="btn-secondary px-3"
                          onClick={() => void changePrice(model.id, model.inputPrice, model.outputPrice)}
                        >
                          改价
                        </button>
                        <button className="btn-secondary px-3" onClick={() => void toggleModelStatus(model.id).catch((error) => setNotice(error instanceof Error ? error.message : '状态更新失败'))}>
                          {model.status === 'enabled' ? '停用' : '启用'}
                        </button>
                        <button className="btn-danger" onClick={() => void removeModel(model.id, model.name)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={open} title="增加模型" onClose={() => setOpen(false)}>
        <form className="grid gap-4" onSubmit={submit}>
          <label><span className="label">模型名称</span><input className="field mt-2" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
          <label><span className="label">服务商</span><input className="field mt-2" value={draft.provider} onChange={(e) => setDraft({ ...draft, provider: e.target.value })} /></label>
          <label><span className="label">模型类型</span><input className="field mt-2" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} /></label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label><span className="label">输入单价</span><input className="field mt-2" type="number" step="0.0000001" value={draft.inputPrice} onChange={(e) => setDraft({ ...draft, inputPrice: Number(e.target.value) })} /></label>
            <label><span className="label">输出单价</span><input className="field mt-2" type="number" step="0.0000001" value={draft.outputPrice} onChange={(e) => setDraft({ ...draft, outputPrice: Number(e.target.value) })} /></label>
            <label><span className="label">优先级</span><input className="field mt-2" type="number" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })} /></label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>取消</button>
            <button className="btn-primary">保存模型</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
