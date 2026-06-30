import { FormEvent, useMemo, useState } from 'react';
import { Activity, Bot, CheckCircle2, Coins, Send, Wallet } from 'lucide-react';
import StatCard from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { streamDeepSeekAnswer } from '../services/deepseek';
import { useGatewayStore } from '../store/gatewayStore';
import { money, tokenPrice } from '../utils/price';
import type { AskResult } from '../types';

export default function UserDashboard() {
  const session = useGatewayStore((state) => state.session);
  const users = useGatewayStore((state) => state.users);
  const models = useGatewayStore((state) => state.models);
  const records = useGatewayStore((state) => state.records);
  const setDefaultModel = useGatewayStore((state) => state.setDefaultModel);
  const askModel = useGatewayStore((state) => state.askModel);
  const loadData = useGatewayStore((state) => state.loadData);
  const rechargeUser = useGatewayStore((state) => state.rechargeUser);
  const [prompt, setPrompt] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<AskResult | null>(null);
  const [streamingAnswer, setStreamingAnswer] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);

  const user = users.find((item) => item.username === session?.username);
  const defaultModel = models.find((model) => model.id === user?.defaultModelId);
  const availableModels = models.filter((model) => model.status === 'enabled');
  const myRecords = useMemo(
    () => records.filter((record) => record.username === session?.username),
    [records, session?.username],
  );

  const modelHealth = useMemo(() => {
    if (!defaultModel) return '未设置默认模型';
    if (defaultModel.status === 'disabled') return '默认模型已停用';
    return '默认模型运行正常';
  }, [defaultModel]);

  if (!user) {
    return (
      <div className="panel p-6 text-sm text-rose-200">
        当前登录用户不存在，请退出后重新登录。
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    setResult(null);
    setStreamingAnswer('');
    if (!prompt.trim()) {
      setMessage('请输入问题内容。');
      return;
    }

    const currentPrompt = prompt.trim();
    const isDeepSeek = defaultModel?.name.trim().toLowerCase() === 'deepseek';

    if (isDeepSeek) {
      setIsStreaming(true);
      try {
        const answer = await streamDeepSeekAnswer(user.username, currentPrompt, session!.token, (_delta, fullText) => {
          setStreamingAnswer(fullText);
        });
        await loadData();
        const refreshedState = useGatewayStore.getState();
        const completedRecord = refreshedState.records.find(
          (record) =>
            record.username === user.username &&
            record.modelId === defaultModel?.id &&
            record.prompt === currentPrompt,
        );
        const refreshedUser = refreshedState.users.find((item) => item.username === user.username);
        setStreamingAnswer(answer);
        if (completedRecord && refreshedUser) {
          setResult({
            record: completedRecord,
            remainingBalance: refreshedUser.balance,
          });
        }
        setMessage(`DeepSeek 调用成功，回答长度 ${answer.length} 字符，记录已由 C++ 后端写入 SQLite。`);
        setPrompt('');
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'DeepSeek 流式调用失败');
      } finally {
        setIsStreaming(false);
      }
    } else {
      const response = await askModel(user.username, currentPrompt);
      if ('error' in response) {
        setMessage(response.error);
        return;
      }
      setResult(response);
      setPrompt('');
    }
  };

  const recharge = async () => {
    const raw = window.prompt('充值金额', '50');
    if (raw === null) return;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage('充值金额必须大于 0');
      return;
    }
    try {
      await rechargeUser(user.username, amount);
      setMessage(`充值成功：${money(amount, 2)}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '充值失败');
    }
  };

  const chooseModel = async (modelId: string) => {
    try {
      await setDefaultModel(user.username, modelId);
      setMessage('默认模型已更新');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '默认模型更新失败');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <h2 className="text-2xl font-semibold text-slate-50">欢迎您，{user.username}</h2>
          <p className="mt-1 text-sm text-slate-500">{modelHealth} · 当前默认模型：{defaultModel?.name ?? '未设置'}</p>
        </div>
        <button className="btn-primary" onClick={() => void recharge()}>
          <Wallet className="h-4 w-4" />
          模拟充值
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard title="当前余额" value={money(user.balance, 6)} hint="由 C++ 后端统一计费与持久化" icon={Wallet} tone="cyan" />
        <StatCard title="默认模型" value={defaultModel?.name ?? '未设置'} hint={defaultModel?.provider ?? '请选择模型'} icon={Bot} tone="violet" />
        <StatCard title="调用次数" value={user.callCount} hint="当前用户累计成功调用" icon={Activity} tone="emerald" />
        <StatCard title="总消费金额" value={money(user.totalCost, 6)} hint="输入与输出 token 累计费用" icon={Coins} tone="amber" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
        <section className="panel p-5">
          <h3 className="text-base font-semibold text-slate-50">可用模型</h3>
          <div className="mt-4 grid gap-3">
            {models.map((model) => {
              const disabled = model.status !== 'enabled';
              const selected = model.id === user.defaultModelId;
              return (
                <button
                  key={model.id}
                  disabled={disabled}
                  onClick={() => void chooseModel(model.id)}
                  className={`rounded-lg border p-4 text-left transition ${
                    selected ? 'border-cyan-300/50 bg-cyan-300/10' : 'border-white/10 bg-white/[0.035] hover:border-cyan-300/30'
                  } ${disabled ? 'cursor-not-allowed opacity-55' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-100">{model.name}</div>
                      <div className="mt-1 text-xs text-slate-500">{model.provider} · {model.type}</div>
                    </div>
                    <StatusBadge status={model.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-400">
                    <span>输入 {tokenPrice(model.inputPrice)}</span>
                    <span>输出 {tokenPrice(model.outputPrice)}</span>
                    <span>优先级 {model.priority}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel p-5">
          <h3 className="text-base font-semibold text-slate-50">发送提问</h3>
          <p className="mt-1 text-sm text-slate-500">使用当前默认模型模拟回答，并实时计算 token 与费用。</p>
          <form className="mt-4 space-y-4" onSubmit={submit}>
            <textarea className="field min-h-36 resize-none" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="请输入你的问题，例如：如何设计一个 AI 网关的计费模块？" />
            {message && <div className="rounded-md border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">{message}</div>}
            <button className="btn-primary" disabled={availableModels.length === 0 || isStreaming}>
              <Send className="h-4 w-4" />
              {isStreaming ? 'DeepSeek 正在流式生成...' : '发送到默认模型'}
            </button>
          </form>
          {(isStreaming || (streamingAnswer && !result)) && (
            <div className="mt-5 rounded-lg border border-cyan-300/20 bg-cyan-400/8 p-4">
              <div className="mb-3 text-sm font-semibold text-cyan-100">
                {isStreaming ? 'DeepSeek 流式响应中' : 'DeepSeek 回答'}
              </div>
              <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                {streamingAnswer || '正在连接 DeepSeek API...'}
              </p>
            </div>
          )}
          {result && (
            <div className="mt-5 rounded-lg border border-emerald-300/20 bg-emerald-400/8 p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-100">
                <CheckCircle2 className="h-4 w-4" />
                调用成功
              </div>
              <div className="space-y-2 text-sm text-slate-300">
                <p><span className="text-slate-500">当前调用模型：</span>{result.record.modelName}</p>
                <p><span className="text-slate-500">模型回答：</span>{result.record.answer}</p>
                <p><span className="text-slate-500">Token：</span>输入 {result.record.inputTokens} / 输出 {result.record.outputTokens} / 总计 {result.record.totalTokens}</p>
                <p><span className="text-slate-500">本次费用：</span>{money(result.record.cost, 6)}，剩余余额 {money(result.remainingBalance, 6)}</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="panel p-5">
        <h3 className="text-base font-semibold text-slate-50">最近调用历史</h3>
        <div className="mt-4 grid gap-3">
          {myRecords.slice(0, 4).map((record) => (
            <div key={record.id} className="rounded-lg border border-white/10 bg-white/[0.035] p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="font-medium text-slate-100">{record.modelName}</div>
                <div className="text-xs text-slate-500">{record.time}</div>
              </div>
              <p className="mt-2 truncate text-sm text-slate-400">{record.prompt}</p>
              <div className="mt-3 text-xs text-cyan-100">总 token {record.totalTokens} · 费用 {money(record.cost, 6)}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
