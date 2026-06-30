import { create } from 'zustand';
import type { AskResult, CallRecord, LlmModel, NewModelInput, NewUserInput, NormalUser, SessionUser } from '../types';

interface GatewayState {
  session: SessionUser | null;
  models: LlmModel[];
  users: NormalUser[];
  records: CallRecord[];
  loading: boolean;
  dataLoaded: boolean;
  loadError: string | null;
  loadData: () => Promise<void>;
  login: (username: string, password: string, role: 'admin' | 'user') => Promise<boolean>;
  logout: () => void;
  refreshData: () => Promise<void>;
  addModel: (input: NewModelInput) => Promise<void>;
  updateModelPrice: (modelId: string, inputPrice: number, outputPrice: number) => Promise<void>;
  toggleModelStatus: (modelId: string) => Promise<void>;
  deleteModel: (modelId: string) => Promise<void>;
  addUser: (input: NewUserInput) => Promise<boolean>;
  deleteUser: (username: string) => Promise<void>;
  updateUserLevel: (username: string, level: NormalUser['level']) => Promise<void>;
  rechargeUser: (username: string, amount: number) => Promise<void>;
  setDefaultModel: (username: string, modelId: string) => Promise<boolean>;
  askModel: (username: string, prompt: string) => Promise<AskResult | { error: string }>;
}

const sessionStorageKey = 'llm-gateway-session';

function readSession(): SessionUser | null {
  try {
    const value = localStorage.getItem(sessionStorageKey);
    if (!value) return null;
    const session = JSON.parse(value) as SessionUser;
    return session.username && session.token && (session.role === 'admin' || session.role === 'user')
      ? session
      : null;
  } catch {
    return null;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = readSession()?.token;
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem(sessionStorageKey);
    }
    throw new Error(data.error || '请求失败');
  }
  return data as T;
}

export const useGatewayStore = create<GatewayState>()((set, get) => ({
  session: readSession(),
  models: [],
  users: [],
  records: [],
  loading: false,
  dataLoaded: false,
  loadError: null,
  loadData: async () => {
    set({ loading: true, loadError: null });
    try {
      const data = await requestJson<{ models: LlmModel[]; users: NormalUser[]; records: CallRecord[] }>('/api/bootstrap');
      set({ ...data, loading: false, dataLoaded: true });
    } catch (error) {
      set({
        ...(!readSession() ? { session: null, dataLoaded: false } : {}),
        loading: false,
        loadError: error instanceof Error ? error.message : '无法加载后端数据',
      });
      throw error;
    }
  },
  login: async (username, password, role) => {
    try {
      const session = await requestJson<SessionUser>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password, role }),
      });
      localStorage.setItem(sessionStorageKey, JSON.stringify(session));
      set({ session });
      await get().loadData();
      return true;
    } catch {
      localStorage.removeItem(sessionStorageKey);
      set({ session: null });
      return false;
    }
  },
  logout: () => {
    void requestJson('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    localStorage.removeItem(sessionStorageKey);
    set({
      session: null,
      models: [],
      users: [],
      records: [],
      dataLoaded: false,
      loadError: null,
    });
  },
  refreshData: async () => {
    await get().loadData();
  },
  addModel: async (input) => {
    await requestJson('/api/models', { method: 'POST', body: JSON.stringify(input) });
    await get().loadData();
  },
  updateModelPrice: async (modelId, inputPrice, outputPrice) => {
    await requestJson(`/api/models/${encodeURIComponent(modelId)}/price`, {
      method: 'POST',
      body: JSON.stringify({ inputPrice, outputPrice }),
    });
    await get().loadData();
  },
  toggleModelStatus: async (modelId) => {
    await requestJson(`/api/models/${encodeURIComponent(modelId)}/toggle`, { method: 'POST' });
    await get().loadData();
  },
  deleteModel: async (modelId) => {
    await requestJson(`/api/models/${encodeURIComponent(modelId)}`, { method: 'DELETE' });
    await get().loadData();
  },
  addUser: async (input) => {
    try {
      await requestJson('/api/users', { method: 'POST', body: JSON.stringify(input) });
      await get().loadData();
      return true;
    } catch {
      return false;
    }
  },
  deleteUser: async (username) => {
    await requestJson(`/api/users/${encodeURIComponent(username)}`, { method: 'DELETE' });
    await get().loadData();
  },
  updateUserLevel: async (username, level) => {
    await requestJson(`/api/users/${encodeURIComponent(username)}/level`, {
      method: 'POST',
      body: JSON.stringify({ level }),
    });
    await get().loadData();
  },
  rechargeUser: async (username, amount) => {
    await requestJson(`/api/users/${encodeURIComponent(username)}/recharge`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
    await get().loadData();
  },
  setDefaultModel: async (username, modelId) => {
    await requestJson(`/api/users/${encodeURIComponent(username)}/default-model`, {
      method: 'POST',
      body: JSON.stringify({ modelId }),
    });
    await get().loadData();
    return true;
  },
  askModel: async (username, prompt) => {
    try {
      const result = await requestJson<AskResult>('/api/ask/simulate', {
        method: 'POST',
        body: JSON.stringify({ username, prompt }),
      });
      await get().loadData();
      return result;
    } catch (error) {
      return { error: error instanceof Error ? error.message : '请求失败' };
    }
  },
}));
