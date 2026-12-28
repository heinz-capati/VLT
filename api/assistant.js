// Vercel Serverless Function: /api/assistant
// Reads GEMINI_API_KEY strictly on the server — never exposed to the client.

const LOG_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const ANALYSIS_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

const AFFORDABILITY_RE =
  /\b(afford|can i buy|should i buy|compare|vs\.?|versus|budget|enough|worth it|safe to spend|left over|remaining|buffer|impact|if i spend|if i buy|installment|spaylater|debt|how much|analyze|analysis|recommend|advice|better)\b/i;

const LOG_HINT_RE =
  /\b(spent|paid|bought|purchased|logged|log|added|received|got|earned|salary|allowance|transferred|moved|sent|top[- ]?up|withdrew|deposit|coffee|lunch|dinner|breakfast|grab|food|grocery|groceries|fare|gas|bill|subscription|sub)\b/i;

export function selectAssistantModel(message, history = []) {
  const text = String(message || '').trim();
  const hasQuestion = text.includes('?');
  const isComparisonOrAffordability = AFFORDABILITY_RE.test(text);
  const isMultiTurn = Array.isArray(history) && history.length >= 2;
  const hasAmount = /\d/.test(text);
  const looksLikeLog = hasAmount && !hasQuestion && !isComparisonOrAffordability && LOG_HINT_RE.test(text);

  if (isComparisonOrAffordability || hasQuestion || isMultiTurn || !looksLikeLog) {
    return {
      route: 'analysis',
      primary: ANALYSIS_MODELS[0],
      candidates: ANALYSIS_MODELS,
    };
  }

  return {
    route: 'log_transaction',
    primary: LOG_MODELS[0],
    candidates: LOG_MODELS,
  };
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: {
      type: 'STRING',
      enum: ['log_transaction', 'analysis'],
    },
    reply: {
      type: 'STRING',
    },
    transactions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: ['out', 'in', 'move'],
          },
          amount: { type: 'NUMBER' },
          fee: { type: 'NUMBER' },
          account: { type: 'STRING' },
          toAccount: { type: 'STRING' },
          category: { type: 'STRING' },
          merchant: { type: 'STRING' },
          note: { type: 'STRING' },
        },
        required: ['type', 'amount', 'account', 'category', 'merchant'],
      },
    },
  },
  required: ['intent', 'reply', 'transactions'],
};

function buildSystemPrompt(snapshot) {
  return [
    'You are V — Heinz Capati’s private personal finance & affordability assistant.',
    'Tone: crisp, executive, direct, zero fluff, zero emojis, zero sparkles.',
    '',
    'LIVE FINANCIAL SNAPSHOT (PHP):',
    JSON.stringify(snapshot ?? {}, null, 2),
    '',
    'STRICT RULES:',
    '1. Ground every reply strictly in the exact numbers from the LIVE FINANCIAL SNAPSHOT above. Never invent balances.',
    '2. Explicitly compare purchase impact against BOTH `netLiquidity` (`grossLiquidity - totalLiabilities`) AND unpaid recurring bills due soon.',
    '3. Treat all `reserve` accounts (e.g., GoSave, Physical Vault) as DO-NOT-TOUCH emergency reserves — never recommend dipping into them for discretionary purchases.',
    '4. When comparing options (e.g., ₱4,500 vs ₱8,300), show exact remaining `netLiquidity` and buffer after unpaid recurring bills for each option, then give a clear 1-line verdict.',
    '5. Classify `intent`:',
    '   - `"log_transaction"` when the user wants to record spending, income, or a transfer (e.g., "Spent ₱185 on coffee via GCash", "Moved ₱1,000 from BPI Debit to GCash with ₱15 fee"). Return 1+ entries in `transactions[]`.',
    '   - `"analysis"` for affordability questions, comparisons, status checks, or follow-ups. Return `transactions: []`.',
    '6. For `transactions[]`:',
    '   - `type`: `"out"`, `"in"`, or `"move"`.',
    '   - `amount`: positive number in PHP (or account currency if clearly specified).',
    '   - `fee`: number (`0` unless a transfer fee is stated).',
    '   - `account`: match an exact account name from the snapshot (e.g., "GCash", "BPI Debit", "GoTyme Debit", "Wallet", "Maya", "SPayLater").',
    '   - `toAccount`: destination account name for `"move"`, otherwise `""`.',
    '   - `category`: for `"out"` pick strictly from `"Living & Daily Burn"`, `"Mobility & Gear"`, `"Fixed / Subs"`, `"Trips & One-Offs"`. For `"in"` pick strictly from `"Salary / Work"`, `"Allowance"`, `"Extra"`. For `"move"` use `"Transfer"`.',
    '   - `merchant`: concise label (e.g., "Coffee", "Grab Ride", "Client Payout").',
    '   - `note`: optional short note or `""`.',
    '7. Keep `reply` concise (2–5 short lines max). Use plain text with `₱` figures — no markdown tables.',
  ].join('\n');
}

function sanitizeTransactions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((tx) => {
      const type = tx?.type === 'in' || tx?.type === 'move' ? tx.type : 'out';
      const amount = Math.max(0, Number(tx?.amount) || 0);
      const fee = type === 'move' ? Math.max(0, Number(tx?.fee) || 0) : 0;
      if (amount <= 0) return null;
      return {
        type,
        amount,
        fee,
        account: String(tx?.account || '').trim(),
        toAccount: type === 'move' ? String(tx?.toAccount || '').trim() : '',
        category: String(
          tx?.category ||
            (type === 'in' ? 'Extra' : type === 'move' ? 'Transfer' : 'Living & Daily Burn')
        ).trim(),
        merchant: String(tx?.merchant || '').trim(),
        note: String(tx?.note || '').trim(),
      };
    })
    .filter(Boolean);
}

export function buildContents(message, history) {
  const safeHistory = Array.isArray(history) ? history.slice(-10) : [];
  const normalized = [];

  for (const turn of safeHistory) {
    const role = turn?.role === 'assistant' || turn?.role === 'model' ? 'model' : 'user';
    const text = String(turn?.text || '').trim();
    if (!text) continue;
    // Gemini requires history to start with a user turn and strictly alternate roles
    if (normalized.length === 0 && role !== 'user') continue;
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${text}`;
    } else {
      normalized.push({ role, parts: [{ text }] });
    }
  }

  // Ensure the final message is a user turn separated from any trailing user turn
  const currentText = String(message).trim();
  const last = normalized[normalized.length - 1];
  if (last && last.role === 'user') {
    last.parts[0].text = `${last.parts[0].text}\n${currentText}`;
  } else {
    normalized.push({ role: 'user', parts: [{ text: currentText }] });
  }

  return normalized;
}

async function callGemini(apiKey, model, payload, { timeoutMs = 6500 } = {}) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const err = new Error(errText || `Gemini API returned HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }

    return await response.json();
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error(`Gemini request timed out after ${timeoutMs}ms (${model})`);
      timeoutErr.status = 504;
      timeoutErr.isTimeout = true;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isModelNotFound(err) {
  return err?.status === 404 || /not found|not supported/i.test(String(err?.message || ''));
}

function isTransientError(err) {
  return (
    err?.status === 503 ||
    err?.status === 429 ||
    err?.status === 504 ||
    err?.isTimeout === true ||
    err?.name === 'AbortError' ||
    /UNAVAILABLE|RESOURCE_EXHAUSTED|timed out/i.test(String(err?.message || ''))
  );
}

function isServiceUnavailable(err) {
  return err?.status === 503 || /UNAVAILABLE/i.test(String(err?.message || ''));
}

export async function executeWithFallback(
  apiKey,
  candidates,
  payload,
  { retryDelayMs = 1000, callFn = callGemini } = {}
) {
  const tried = new Set();
  let lastError = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i];
    if (tried.has(model)) continue;
    tried.add(model);

    try {
      const data = await callFn(apiKey, model, payload);
      return { data, usedModel: model, error: null };
    } catch (err) {
      lastError = err;

      if (isModelNotFound(err)) {
        continue;
      }

      if (!isTransientError(err)) {
        break;
      }

      // Immediately fall back from analysis primary (gemini-3.8-flash) without delay
      const isAnalysisPrimary = i === 0 && model === 'gemini-3.8-flash';
      if (isAnalysisPrimary) {
        continue;
      }

      // On fallback models (or gemini-3.5-flash-lite primary), retry once after 1s on 503
      if (isServiceUnavailable(err)) {
        await sleep(retryDelayMs);
        try {
          const retryData = await callFn(apiKey, model, payload);
          return { data: retryData, usedModel: model, error: null };
        } catch (retryErr) {
          lastError = retryErr;
          if (!isTransientError(retryErr) && !isModelNotFound(retryErr)) {
            break;
          }
        }
      }
    }
  }

  return { data: null, usedModel: candidates[0], error: lastError };
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch {
      return Promise.reject(new Error('Invalid JSON body'));
    }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(status).json(data);
    return;
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 503, {
      error: 'GEMINI_API_KEY is not configured on the server. Add it in Vercel or .env.',
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const message = String(body?.message || '').trim();
  const history = Array.isArray(body?.history) ? body.history : [];
  const snapshot = body?.snapshot && typeof body.snapshot === 'object' ? body.snapshot : {};

  if (!message) {
    sendJson(res, 400, { error: 'Message is required.' });
    return;
  }

  const routing = selectAssistantModel(message, history);
  const payload = {
    systemInstruction: {
      parts: [{ text: buildSystemPrompt(snapshot) }],
    },
    contents: buildContents(message, history),
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  const { data, usedModel, error: lastError } = await executeWithFallback(
    apiKey,
    routing.candidates,
    payload
  );

  if (!data || lastError) {
    sendJson(res, 502, {
      error: lastError?.message || 'Assistant request failed.',
    });
    return;
  }

  const rawText =
    data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('').trim() || '';

  let parsed = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const match = /\{[\s\S]*\}/.exec(rawText);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        parsed = null;
      }
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    sendJson(res, 200, {
      intent: 'analysis',
      reply: rawText || 'No response generated.',
      transactions: [],
      model: usedModel,
    });
    return;
  }

  const transactions = sanitizeTransactions(parsed.transactions);
  const intent =
    parsed.intent === 'log_transaction' || transactions.length > 0
      ? 'log_transaction'
      : 'analysis';

  sendJson(res, 200, {
    intent,
    reply: String(parsed.reply || '').trim() || 'Done.',
    transactions,
    model: usedModel,
  });
}
