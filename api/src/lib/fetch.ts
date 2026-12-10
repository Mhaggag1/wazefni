/** fetch موحّد بـ timeout — أي مصدر بيفشل لوحده من غير ما يوقف الباقي */
export async function fetchJson<T = unknown>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20_000,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'WazefniBot/0.1 (+https://wazefni.example/bot)',
      Accept: 'application/json',
      ...init.headers,
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} ${response.statusText} ${body.slice(0, 200)}`);
  }

  return (await response.json()) as T;
}
