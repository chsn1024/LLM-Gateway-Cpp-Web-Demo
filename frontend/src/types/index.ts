export type Role = 'admin' | 'user';

export type ModelStatus = 'enabled' | 'disabled';

export interface LlmModel {
  id: string;
  name: string;
  provider: string;
  type: string;
  inputPrice: number;
  outputPrice: number;
  status: ModelStatus;
  priority: number;
  callCount: number;
}

export interface NormalUser {
  username: string;
  level: '普通用户' | 'VIP用户' | '企业用户';
  balance: number;
  defaultModelId: string;
  callCount: number;
  totalCost: number;
}

export interface SessionUser {
  username: string;
  role: Role;
  token: string;
}

export interface CallRecord {
  id: string;
  time: string;
  username: string;
  modelId: string;
  modelName: string;
  prompt: string;
  answer: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
}

export interface NewModelInput {
  name: string;
  provider: string;
  type: string;
  inputPrice: number;
  outputPrice: number;
  priority: number;
}

export interface NewUserInput {
  username: string;
  password: string;
  level: NormalUser['level'];
  balance: number;
  defaultModelId: string;
}

export interface AskResult {
  record: CallRecord;
  remainingBalance: number;
}

export interface CallCommitInput {
  username: string;
  prompt: string;
  answer: string;
}
