// İstemci API yardımcıları: aynı kökenli çerez oturumu ve CSRF başlığı.

// Oturum süresi dolduğunda (8 saat) sunucu yeni bir oturum açar; açık kalan sayfa ise eski CSRF
// belirtecini göndermeye devam eder ve istek "Geçersiz istek" ile reddedilir. Bu durumda güncel
// belirteci okuyup isteği bir kez yeniden deneriz.
async function freshCsrf(): Promise<string | undefined> {
  const response = await fetch('/api/session', { credentials: 'same-origin' });
  const data = await response.json().catch(() => null);
  return data?.csrf;
}

export async function sendWithCsrf(path: string, init: RequestInit, csrf: string | undefined): Promise<Response> {
  const attempt = (token: string | undefined) => fetch(path, { ...init, credentials: 'same-origin', headers: { ...(init.headers as Record<string, string>), 'X-CSRF-Token': token || '' } });
  const first = await attempt(csrf);
  if (first.status !== 403) return first;
  const body = await first.clone().json().catch(() => null);
  if (!String(body?.error || '').startsWith('Geçersiz istek')) return first;
  const token = await freshCsrf();
  return token ? attempt(token) : first;
}

export async function request<T>(path: string, csrf?: string, body?: unknown, method: 'POST' | 'PUT' | 'DELETE' = 'POST'): Promise<T> {
  const actualMethod = method === 'DELETE' ? 'DELETE' : body === undefined ? 'GET' : method;
  const init: RequestInit = {
    method: actualMethod,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  };
  const response = actualMethod === 'GET' ? await fetch(path, { ...init, credentials: 'same-origin' }) : await sendWithCsrf(path, init, csrf);
  const data = await response.json().catch(() => ({ error: 'Sunucu yanıtı okunamadı.' }));
  if (!response.ok) throw new Error(data.error || 'İşlem başarısız.');
  return data as T;
}

export async function uploadPdf(path: string, csrf: string, file: File): Promise<any> {
  const data = new FormData();
  data.set('file', file);
  const response = await sendWithCsrf(path, { method: 'POST', body: data }, csrf);
  const result = await response.json().catch(() => ({ error: 'Sunucu yanıtı okunamadı.' }));
  if (!response.ok) throw new Error(result.error || 'CV yüklenemedi.');
  return result;
}
