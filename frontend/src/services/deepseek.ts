export async function streamDeepSeekAnswer(
  username: string,
  prompt: string,
  token: string,
  onDelta: (delta: string, fullText: string) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/deepseek`);
    let fullText = '';
    let settled = false;

    const finishWithError = (message: string) => {
      if (settled) return;
      settled = true;
      socket.close();
      reject(new Error(message));
    };

    socket.onopen = () => {
      socket.send(JSON.stringify({ username, prompt, token }));
    };

    socket.onmessage = (message) => {
      let payload: { event?: string; data?: Record<string, unknown> };
      try {
        payload = JSON.parse(String(message.data));
      } catch {
        finishWithError('C++ 后端返回了无法解析的流式消息');
        return;
      }

      if (payload.event === 'delta') {
        const delta = String(payload.data?.content || '');
        fullText += delta;
        onDelta(delta, fullText);
      } else if (payload.event === 'error') {
        finishWithError(String(payload.data?.error || 'DeepSeek 流式请求失败'));
      } else if (payload.event === 'done') {
        fullText = String(payload.data?.answer || fullText);
        settled = true;
        socket.close();
        resolve(fullText);
      }
    };

    socket.onerror = () => {
      finishWithError('无法连接 C++ WebSocket 流式服务');
    };

    socket.onclose = () => {
      if (!settled) finishWithError('C++ WebSocket 连接提前关闭');
    };
  });
}
