// Vercel Serverless Function: /api/assistant
// Reads GEMINI_API_KEY strictly on the server — never exposed to the client.

const LOG_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const ANALYSIS_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

const VALID_VERDICTS = [
  'Comfortable',
  'Tight — Doable',
  'Risky — Dips Into Reserves',
  'Not Affordable',
];

const MAX_MESSAGE_LENGTH = 500;

const AFFORDABILITY_RE =
  /\b(afford|can i buy|should i buy|compare|vs\.?|versus|budget|enough|worth it|safe to spend|left over|remaining|buffer|impact|if i spend|if i buy|installment|spaylater|debt|how much|analyze|analysis|recommend|advice|better|what if|can i)\b/i;

const LOG_HINT_RE =
  /\b(spent|paid|bought|purchased|logged|log|added|received|got|earned|salary|allowance|transferred|moved|sent|top[- ]?up|withdrew|deposit|coffee|lunch|dinner|breakfast|snack|milk ?tea|grab|food|grocery|groceries|fare|commute|gas|fuel|parking|bill|subscription|sub|gcash|maya|bpi|gotyme|wallet|cash)\b/i;

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function selectAssistantModel(message, history = []) {
  const text = String(message || '').trim();
  const hasQuestion = text.includes('?');
  const isComparisonOrAffordability = AFFORDABILITY_RE.test(text);
  const isMultiTurn = Array.isArray(history) && history.length >= 2;
  const hasAmount = /\d/.test(text);
  const looksLikeLog =
    hasAmount &&
    !hasQuestion &&
    !isComparisonOrAffordability &&
    (LOG_HINT_RE.test(text) || text.split(/\s+/).length <= 5);

  if (isComparisonOrAffordability || hasQuestion || isMultiTurn || !looksLikeLog) {
    return {
      route: 'analysis',
      primary: ANALYSIS_MODELS[0],
      candidates: ANALYSIS_MODELS,
    };
  }

  return {
    route: 'log',
    primary: LOG_MODELS[0],
    candidates: LOG_MODELS,
  };
}

export function computeQuantContext(snapshot = {}) {
  const rawSpendable = Array.isArray(snapshot?.spendableAccounts)
    ? snapshot.spendableAccounts
    : [];

  const liquidAccounts = rawSpendable
    .map((a) => ({
      name: String(a?.name || '').trim(),
      balancePhp: round2(a?.balancePhp ?? a?.balance ?? 0),
    }))
    .filter((a) => a.name)
    .sort((a, b) => b.balancePhp - a.balancePhp);

  const computedGross = liquidAccounts.reduce((sum, a) => sum + a.balancePhp, 0);
  const grossLiquidity = round2(
    snapshot?.grossLiquidity !== undefined ? snapshot.grossLiquidity : computedGross
  );

  const liabilities = Array.isArray(snapshot?.liabilities)
    ? snapshot.liabilities.map((l) => {
        const owedPhp = round2(l?.owedPhp ?? l?.balancePhp ?? l?.balance ?? 0);
        const creditLimitPhp =
          l?.creditLimitPhp !== null && l?.creditLimitPhp !== undefined
            ? round2(l.creditLimitPhp)
            : null;
        return {
          name: String(l?.name || '').trim(),
          owedPhp,
          creditLimitPhp,
          remainingLimitPhp:
            creditLimitPhp !== null ? Math.max(0, round2(creditLimitPhp - owedPhp)) : null,
          dueDate: l?.dueDate || null,
        };
      })
    : [];

  const computedDebt = liabilities.reduce((sum, l) => sum + l.owedPhp, 0);
  const totalDebt = round2(
    snapshot?.totalLiabilities !== undefined
      ? snapshot.totalLiabilities
      : snapshot?.totalDebt !== undefined
        ? snapshot.totalDebt
        : computedDebt
  );

  const netLiquidity = round2(grossLiquidity - totalDebt);

  const reserveAccounts = Array.isArray(snapshot?.reserveAccounts)
    ? snapshot.reserveAccounts.map((r) => ({
        name: String(r?.name || '').trim(),
        balancePhp: round2(r?.balancePhp ?? r?.balance ?? 0),
        policy: 'DO NOT TOUCH unless emergency',
      }))
    : [];

  const reserveTotal = round2(
    snapshot?.reserveTotal !== undefined
      ? snapshot.reserveTotal
      : reserveAccounts.reduce((sum, r) => sum + r.balancePhp, 0)
  );

  // Pull upcoming recurring bills within the next 14 days (including overdue / due today)
  const billSource = Array.isArray(snapshot?.recurringBills)
    ? snapshot.recurringBills
    : Array.isArray(snapshot?.unpaidRecurring)
      ? snapshot.unpaidRecurring
      : [];

  const upcomingBills14d = billSource
    .filter((b) => {
      if (b?.isPaidThisMonth) return false;
      const days = Number(b?.daysUntil);
      return Number.isFinite(days) && days <= 14;
    })
    .map((b) => ({
      name: String(b?.name || '').trim(),
      amountPhp: round2(b?.amountPhp ?? b?.amount ?? 0),
      dueDate: b?.dueDate || '',
      daysUntil: Number(b?.daysUntil ?? 0),
      status: b?.status || 'upcoming',
    }))
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const upcomingBills14dSum = round2(
    upcomingBills14d.reduce((sum, b) => sum + b.amountPhp, 0)
  );

  const freeBuffer = round2(netLiquidity - upcomingBills14dSum);

  // Compute 30-day burn rate from passed transactions (if available)
  let recentSpend30d = null;
  if (Array.isArray(snapshot?.recentTransactions30d) && snapshot.recentTransactions30d.length > 0) {
    const total30d = round2(
      snapshot.recentTransactions30d.reduce((sum, tx) => {
        const amt = Number(tx?.phpAmount ?? tx?.amount ?? 0);
        return sum + (Number.isFinite(amt) && amt > 0 ? amt : 0);
      }, 0)
    );
    const weeklyBurnAvg = round2(total30d / (30 / 7));
    const dailyBurnAvg = round2(total30d / 30);
    recentSpend30d = {
      total30d,
      weeklyBurnAvg,
      dailyBurnAvg,
      entryCount: snapshot.recentTransactions30d.length,
    };
  } else if (snapshot?.recentSpend30d && typeof snapshot.recentSpend30d === 'object') {
    recentSpend30d = snapshot.recentSpend30d;
  }

  return {
    today: snapshot?.today || null,
    grossLiquidity,
    totalDebt,
    netLiquidity,
    upcomingBills14d,
    upcomingBills14dSum,
    freeBuffer,
    liquidAccounts,
    liabilities,
    reserveTotal,
    reserveAccounts,
    recentSpend30d,
  };
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: {
      type: 'STRING',
      enum: ['analysis', 'log', 'question'],
    },
    verdict: {
      type: 'STRING',
      nullable: true,
      enum: VALID_VERDICTS,
    },
    remainingBuffer: {
      type: 'NUMBER',
      nullable: true,
    },
    suggestedAccount: {
      type: 'STRING',
      nullable: true,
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
  required: ['intent', 'verdict', 'remainingBuffer', 'suggestedAccount', 'reply', 'transactions'],
};

function buildSystemPrompt(quantContext) {
  return [
    'You are V — Heinz Capati’s private quant-desk personal finance assistant.',
    'Voice: crisp, sharp, institutional-grade desk analysis. Zero greetings, zero filler, zero emojis, zero sparkles.',
    '',
    'PRE-COMPUTED FINANCIAL CONTEXT (PHP — AUTHORITATIVE):',
    JSON.stringify(quantContext, null, 2),
    '',
    '4-TIER AFFORDABILITY VERDICT SCALE (for purchase / affordability checks):',
    'Let remaining = freeBuffer - purchaseAmount (where freeBuffer = netLiquidity - upcomingBills14dSum).',
    '- "Comfortable": remaining > 5000 AND remaining > 0.5 * freeBuffer. Reserves untouched.',
    '- "Tight — Doable": remaining >= 0 AND (remaining <= 5000 OR remaining <= 0.5 * freeBuffer). Covered without reserves, thin buffer.',
    '- "Risky — Dips Into Reserves": remaining < 0 AND purchaseAmount <= grossLiquidity. Requires delaying debt payoff or touching reserves.',
    '- "Not Affordable": purchaseAmount > grossLiquidity. Exceeds total liquid cash — state exact shortfall (purchaseAmount - grossLiquidity).',
    '',
    'RESPONSE RULES:',
    '1. Ground every number strictly in PRE-COMPUTED FINANCIAL CONTEXT. Do NOT dip into reserveAccounts (GoSave, Physical Vault) for discretionary purchases.',
    '2. Keep `reply` strictly 2–3 sharp sentences max. Plain text with `₱` figures (no markdown tables, no bullets).',
    '3. For `intent: "analysis"` (affordability / comparison checks):',
    '   - Set `verdict` to the exact tier above, `remainingBuffer` to the exact numeric `freeBuffer - purchaseAmount` (for comparisons, use the safer/primary option), and `suggestedAccount` to the best account name from `liquidAccounts` (sorted highest-to-lowest) or `null` if Not Affordable.',
    '   - In `reply`, explicitly include: (a) exact remaining Net Liquidity / freeBuffer after the purchase + 14-day upcoming bills, (b) which liquid account to pay from, and (c) one crisp practical note (necessity vs. discretionary when Tight/Risky, or how many days of normal spend the remaining buffer covers if `recentSpend30d.dailyBurnAvg > 0`).',
    '   - Return `transactions: []`.',
    '4. For `intent: "question"` (general balance/status/debt questions without a purchase amount):',
    '   - Set `verdict: null`, `remainingBuffer: null`, `suggestedAccount: null`, `transactions: []`.',
    '   - Answer directly in 2–3 crisp sentences grounded in the exact numbers.',
    '5. For `intent: "log"` (recording spending/income/transfer, including terse shorthand like "coffee 120 gcash"): ',
    '   - Set `verdict: null`, `remainingBuffer: null`, `suggestedAccount: null`.',
    '   - Populate `transactions[]` with real account names from `liquidAccounts` / `liabilities`:',
    '     - `type`: "out" | "in" | "move"',
    '     - `amount`: positive number',
    '     - `fee`: number (0 unless stated)',
    '     - `account`: source/target account name',
    '     - `toAccount`: destination account name for "move", else ""',
    '     - `category`: for "out" use "Living & Daily Burn" | "Mobility & Gear" | "Fixed / Subs" | "Trips & One-Offs"; for "in" use "Salary / Work" | "Allowance" | "Extra"; for "move" use "Transfer".',
    '     - `merchant`: concise title (e.g., "Coffee", "Grab Ride")',
    '     - `note`: short note or ""',
    '   - Keep `reply` to 1 crisp line confirming what is queued for review.',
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

  if (message.length > MAX_MESSAGE_LENGTH) {
    sendJson(res, 400, {
      error: `Message exceeds ${MAX_MESSAGE_LENGTH}-character limit.`,
    });
    return;
  }

  const quantContext = computeQuantContext(snapshot);
  const routing = selectAssistantModel(message, history);
  const payload = {
    systemInstruction: {
      parts: [{ text: buildSystemPrompt(quantContext) }],
    },
    contents: buildContents(message, history),
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 350,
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
      verdict: null,
      remainingBuffer: null,
      suggestedAccount: null,
      reply: rawText || 'No response generated.',
      transactions: [],
      model: usedModel,
    });
    return;
  }

  const transactions = sanitizeTransactions(parsed.transactions);
  let intent = 'analysis';
  if (parsed.intent === 'log' || parsed.intent === 'log_transaction' || transactions.length > 0) {
    intent = 'log';
  } else if (parsed.intent === 'question') {
    intent = 'question';
  }

  const verdict = VALID_VERDICTS.includes(parsed.verdict) ? parsed.verdict : null;
  const remainingBuffer =
    parsed.remainingBuffer !== null &&
    parsed.remainingBuffer !== undefined &&
    Number.isFinite(Number(parsed.remainingBuffer))
      ? round2(parsed.remainingBuffer)
      : null;
  const suggestedAccount =
    typeof parsed.suggestedAccount === 'string' && parsed.suggestedAccount.trim()
      ? parsed.suggestedAccount.trim()
      : null;

  sendJson(res, 200, {
    intent,
    verdict,
    remainingBuffer,
    suggestedAccount,
    reply: String(parsed.reply || '').trim() || 'Done.',
    transactions,
    model: usedModel,
  });
}
