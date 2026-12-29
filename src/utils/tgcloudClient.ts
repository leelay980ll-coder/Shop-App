export interface TgCloudCallResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

interface ServerlessWebApp {
  initData?: string;
  Serverless?: {
    call: (
      endpoint: string,
      input: Record<string, unknown>,
      callback: (
        err: { message?: string; type?: string; parameters?: Record<string, unknown> } | null,
        result?: unknown
      ) => void
    ) => void;
  };
}

export function hasTgCloudServerless(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return false;
  }
  const tg = window.Telegram?.WebApp as ServerlessWebApp | undefined;
  return Boolean(
    tg?.initData &&
      typeof tg.initData === 'string' &&
      tg.initData.trim().length > 0 &&
      tg?.Serverless &&
      typeof tg.Serverless.call === 'function'
  );
}

export function callTgCloudEndpoint<T = unknown>(
  endpoint: string,
  input: Record<string, unknown> = {}
): Promise<TgCloudCallResult<T>> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ ok: false, error: 'NO_WINDOW' });
  }
  const tg = window.Telegram?.WebApp as ServerlessWebApp | undefined;
  if (!tg?.Serverless || typeof tg.Serverless.call !== 'function') {
    return Promise.resolve({ ok: false, error: 'SERVERLESS_UNAVAILABLE' });
  }

  return new Promise((resolve) => {
    try {
      tg.Serverless!.call(endpoint, input, (err, result) => {
        if (err) {
          resolve({
            ok: false,
            error: err.message || 'Endpoint error',
            code: typeof err.parameters?.code === 'string' ? err.parameters.code : err.type,
          });
          return;
        }
        resolve({ ok: true, data: result as T });
      });
    } catch (e) {
      resolve({
        ok: false,
        error: e instanceof Error ? e.message : 'Call failed',
      });
    }
  });
}
