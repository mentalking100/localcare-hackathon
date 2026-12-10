const base = process.env.QWEN_BASE_URL;
export const model = 'qwen3.7-plus';
const key = (process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY || '').trim();
export const configured = () => Boolean(key);
export async function callQwen(messages, { json = false } = {}) {
  const settings = { stream: false, max_tokens: json ? 1400 : 128, enable_thinking: false };
  if (json) Object.assign(settings, { temperature: 0, top_p: 1, response_format: { type: 'json_object' } });
  const trace = { model, settings, httpStatus: null, responded: false, attempted: false, requestId: null, started: null, finished: null };
  if (!key) return { trace, error: '행사 키 입력 대기' };
  if (!base) return { trace, error: '행사 모델 엔드포인트 설정 필요' };
  trace.attempted = true;
  trace.started = new Date().toISOString();
  try {
    const response = await fetch(base + '/chat/completions', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(80000),
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages, ...settings })
    });
    trace.httpStatus = response.status;
    trace.requestId = response.headers.get('x-request-id');
    if (!response.ok) return { trace, error: '행사 Qwen 요청 실패 (HTTP ' + response.status + ')' };
    const data = await response.json();
    if (!trace.requestId && typeof data.id === 'string') trace.requestId = data.id;
    const content = data.choices?.[0]?.message?.content;
    trace.responded = typeof content === 'string' && Boolean(content.trim());
    return trace.responded ? { trace, content } : { trace, content: typeof content === 'string' ? content : null, error: 'Qwen 응답 본문이 비어 있습니다.' };
  } catch {
    return { trace, error: '행사 Qwen 서버에 연결하거나 응답을 읽지 못했습니다.' };
  } finally {
    trace.finished = new Date().toISOString();
  }
}
