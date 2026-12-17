// İstemci API yardımcıları: aynı kökenli çerez oturumu ve CSRF başlığı.
export async function request<T>(path: string, csrf?: string, body?: unknown, method: 'POST' | 'PUT' | 'DELETE' = 'POST'): Promise<T> {
  const actualMethod = method === 'DELETE' ? 'DELETE' : body === undefined ? 'GET' : method;
  const response = await fetch(path, {
    method: actualMethod,
    credentials: 'same-origin',
    headers: {
      ...(actualMethod === 'GET' ? {} : { 'X-CSRF-Token': csrf || '' }),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({ error: 'Sunucu yanıtı okunamadı.' }));
  if (!response.ok) throw new Error(data.error || 'İşlem başarısız.');
  return data as T;
}

export async function uploadPdf(path: string, csrf: string, file: File): Promise<any> {
  const data = new FormData();
  data.set('file', file);
  const response = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf }, body: data });
  const result = await response.json().catch(() => ({ error: 'Sunucu yanıtı okunamadı.' }));
  if (!response.ok) throw new Error(result.error || 'CV yüklenemedi.');
  return result;
}
