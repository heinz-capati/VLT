import { daysUntilLocalDate, getLocalDateString } from './format';

export const SAMPLE_STATEMENT_TEXT = `2026-12-27 | Coffee | -150 | Wallet
2026-12-26 | Grab Ride to BGC | -320 | GCash
BPI: You have paid PHP 480.00 to Jollibee on Dec 25, 2026.
Maya: Received PHP 2,500.00 from Client Payout on 2026-12-24`;

const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function parseDateFromText(line, fallbackDate) {
  // ISO: YYYY-MM-DD
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(line);
  if (iso) {
    return { date: iso[1], matched: iso[0] };
  }

  // MM/DD/YYYY or MM-DD-YYYY
  const mdy = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(line);
  if (mdy) {
    const mm = String(Number(mdy[1])).padStart(2, '0');
    const dd = String(Number(mdy[2])).padStart(2, '0');
    return { date: `${mdy[3]}-${mm}-${dd}`, matched: mdy[0] };
  }

  // Dec 27, 2026 or Dec 27
  const textMonthFirst = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/i.exec(
    line
  );
  if (textMonthFirst) {
    const year = textMonthFirst[3]
      ? Number(textMonthFirst[3])
      : new Date().getFullYear();
    const month = MONTHS[textMonthFirst[1].slice(0, 3).toLowerCase()];
    const day = Number(textMonthFirst[2]);
    return {
      date: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      matched: textMonthFirst[0],
    };
  }

  // 27 Dec 2026 or 27 Dec
  const textDayFirst = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:,?\s+(\d{4}))?\b/i.exec(
    line
  );
  if (textDayFirst) {
    const year = textDayFirst[3]
      ? Number(textDayFirst[3])
      : new Date().getFullYear();
    const month = MONTHS[textDayFirst[2].slice(0, 3).toLowerCase()];
    const day = Number(textDayFirst[1]);
    return {
      date: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      matched: textDayFirst[0],
    };
  }

  return { date: fallbackDate, matched: '' };
}

function matchAccountFromText(text, accounts, fallbackId) {
  const hay = String(text || '').toLowerCase();
  if (!hay) return fallbackId;

  // Prefer exact account name match (longest first)
  const byNameLen = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of byNameLen) {
    if (acc.name && hay.includes(acc.name.toLowerCase())) {
      return acc.id;
    }
  }
  // Then institution match
  const byInstLen = [...accounts].sort(
    (a, b) => b.institution.length - a.institution.length
  );
  for (const acc of byInstLen) {
    const inst = acc.institution.toLowerCase();
    if (inst && hay.includes(inst)) {
      return acc.id;
    }
  }
  return fallbackId;
}

function inferCategory(type, merchant) {
  const hay = String(merchant || '').toLowerCase();
  if (type === 'in') {
    if (/salary|payroll|payout|client|freelance|wage|bonus/.test(hay)) {
      return 'Salary / Work';
    }
    if (/allowance|baon|gift/.test(hay)) {
      return 'Allowance';
    }
    return 'Extra';
  }
  if (/grab|angkas|joyride|move it|gas|fuel|shell|petron|caltex|parking|toll|lrt|mrt|bus|taxi|car|navara|oil/.test(hay)) {
    return 'Mobility & Gear';
  }
  if (/gemini|youtube|canva|apple|icloud|netflix|spotify|chatgpt|openai|claude|internet|pldt|globe|smart|meralco|maynilad|water|electric|rent|sub/.test(hay)) {
    return 'Fixed / Subs';
  }
  if (/hotel|flight|airbnb|trip|travel|concert|ticket|party|vacation/.test(hay)) {
    return 'Trips & One-Offs';
  }
  return 'Living & Daily Burn';
}

function checkDuplicate(amount, txDate, existingTransactions) {
  const parsedDate = new Date(`${txDate}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return false;

  for (const tx of existingTransactions) {
    const amountMatch =
      Math.abs(Math.abs(Number(tx.php_amount || 0)) - amount) < 0.01 ||
      Math.abs(Math.abs(Number(tx.amount || 0)) - amount) < 0.01;
    if (!amountMatch) continue;
    const diff = daysUntilLocalDate(tx.tx_date, parsedDate);
    if (diff !== null && Math.abs(diff) <= 1) {
      return true;
    }
  }
  return false;
}

function parseAmountToken(raw) {
  const cleaned = String(raw || '')
    .replace(/php|₱|\s/gi, '')
    .replace(/,/g, '');
  const match = /([+-]?\d+(?:\.\d{1,2})?)/.exec(cleaned);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val === 0) return null;
  return {
    value: Math.abs(val),
    hasMinus: match[1].startsWith('-'),
    hasPlus: match[1].startsWith('+'),
  };
}

export function parseStatementText(rawText, accounts = [], existingTransactions = []) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const today = getLocalDateString();
  const defaultAccountId =
    accounts.find((a) => a.tier === 'spendable')?.id ?? accounts[0]?.id ?? '';

  const results = [];

  lines.forEach((line, idx) => {
    let date = today;
    let merchant = '';
    let amount = null;
    let type = 'out';
    let accountId = defaultAccountId;

    if (line.includes('|') || line.includes('\t')) {
      const sep = line.includes('|') ? '|' : '\t';
      const parts = line.split(sep).map((p) => p.trim()).filter(Boolean);

      for (const part of parts) {
        if (!amount) {
          const parsedAmt = parseAmountToken(part);
          if (parsedAmt && !/^\d{4}-\d{2}-\d{2}$/.test(part) && !/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(part)) {
            amount = parsedAmt.value;
            if (parsedAmt.hasPlus) type = 'in';
            else if (parsedAmt.hasMinus) type = 'out';
            continue;
          }
        }
        const dateHit = parseDateFromText(part, '');
        if (dateHit.date && dateHit.matched === part) {
          date = dateHit.date;
          continue;
        }
        const accMatch = matchAccountFromText(part, accounts, null);
        if (accMatch && part.length <= 28) {
          accountId = accMatch;
          continue;
        }
        if (!merchant) {
          merchant = part;
        } else {
          merchant = `${merchant} · ${part}`;
        }
      }
    } else {
      // Freeform SMS / bank copy-paste
      const dateHit = parseDateFromText(line, today);
      date = dateHit.date;

      const amtMatch = /([+-]?)\s*(?:php|₱)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(line);
      if (amtMatch) {
        amount = Number(amtMatch[2].replace(/,/g, ''));
        if (amtMatch[1] === '+') type = 'in';
        else if (amtMatch[1] === '-') type = 'out';
      } else {
        const stripped = dateHit.matched ? line.replace(dateHit.matched, ' ') : line;
        const fallbackAmt = /([+-]?)\s*([\d,]+\.\d{2})\b/.exec(stripped);
        if (fallbackAmt) {
          amount = Number(fallbackAmt[2].replace(/,/g, ''));
          if (fallbackAmt[1] === '+') type = 'in';
          else if (fallbackAmt[1] === '-') type = 'out';
        }
      }

      if (/\b(received|credited|deposited|refund|cash[- ]?in|salary|payout)\b/i.test(line)) {
        type = 'in';
      } else if (/\b(paid|sent|spent|debited|purchased|charged|withdrew|order)\b/i.test(line)) {
        type = 'out';
      }

      accountId = matchAccountFromText(line, accounts, defaultAccountId);

      // Extract merchant heuristically ("to X" / "from X" / "at X")
      const prepMatch = /\b(?:to|from|at)\s+([A-Za-z0-9&'. -]{2,36}?)(?:\s+on\b|\s+via\b|\s+ref\b|[.,;]|$)/i.exec(
        line
      );
      if (prepMatch) {
        merchant = prepMatch[1].trim();
      } else {
        merchant = line
          .replace(dateHit.matched || '', '')
          .replace(/([+-]?)\s*(?:php|₱)\s*[\d,]+(?:\.\d{1,2})?/gi, '')
          .replace(/^(bpi|gcash|maya|gotyme|spaylater)\s*[:\-]?\s*/i, '')
          .replace(/\s+/g, ' ')
          .replace(/^[.,:\- ]+|[.,:\- ]+$/g, '')
          .slice(0, 40)
          .trim();
      }
    }

    if (!amount || !Number.isFinite(amount) || amount <= 0) return;

    const category = inferCategory(type, merchant);
    const isDuplicate = checkDuplicate(amount, date, existingTransactions);

    results.push({
      id: `stg-${Date.now()}-${idx}`,
      raw: line,
      checked: !isDuplicate,
      isDuplicate,
      tx_date: date,
      type,
      amount,
      merchant: merchant || (type === 'in' ? 'Inflow' : 'Expense'),
      account_id: accountId,
      category,
      is_event: false,
    });
  });

  return results;
}
