// @ts-check

// ══════════════════════════════════════════════════════════════
// csv.js  ―  CSV パース共通ヘルパー（マネックス証券フォーマット）
//
// 純粋関数のみ。Position オブジェクトの組み立てやUI更新は呼び出し側で行う。
//
// 依存: funds.js (fundSymbolFromName)
// 読込順: funds.js → csv.js → data.js → import.js
// ══════════════════════════════════════════════════════════════

import { fundSymbolFromName } from './funds.js';

/**
 * @typedef {Object} PartialPosition
 * @property {string} [symbol]
 * @property {string} [ticker]
 * @property {number | null} [price]
 * @property {number | null} [avgCost]
 * @property {number | null} [shares]
 * @property {number | null} [value]
 * @property {null} [dayCh]
 * @property {null} [dayPct]
 * @property {number | null} [pnl]
 * @property {number | null} [pnlPct]
 */

/**
 * @param {string} s
 * @returns {string}
 */
function normalizeStr(s) {
  return s.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
          .replace(/　/g, ' ')
          .trim();
}

/**
 * @param {string} text
 * @returns {Array<Array<string>>}
 */
function parseCsvText(text) {
  const rows = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    const row = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQ) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') inQ = false;
        else cur += c;
      } else {
        if (c === '"') inQ = true;
        else if (c === ',') { row.push(cur); cur = ''; }
        else cur += c;
      }
    }
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

/**
 * @param {string | number | null} s
 * @returns {number | null}
 */
function parseNum(s) {
  if (s == null || s === '') return null;
  const n = parseFloat(String(s).replace(/[,\s%]/g, ''));
  return isFinite(n) ? n : null;
}

/**
 * @param {Array<string>} headerRow
 * @returns {'jp' | 'us' | 'fund' | null}
 */
function detectCsvType(headerRow) {
  const h = headerRow.map(c => c.trim());
  if (h.includes('銘柄コード'))              return 'jp';
  if (h.some(c => c.includes('保有数[株]'))) return 'us';
  if (h.includes('基準価額'))                return 'fund';
  return null;
}

/**
 * @param {Array<string>} row
 * @returns {PartialPosition | null}
 */
function parseJpRow(row) {
  const symbol = row[3]?.trim();
  if (!symbol) return null;
  const avgCost = parseNum(row[8]);
  const shares  = parseNum(row[9]);
  const pnl     = parseNum(row[13]);
  const pnlPct  = (avgCost != null && shares != null && avgCost > 0 && shares > 0 && pnl != null)
    ? pnl / (avgCost * shares) * 100 : null;
  return { symbol, price: parseNum(row[7]), avgCost, shares, value: parseNum(row[12]), pnl, pnlPct };
}

/**
 * @param {Array<string>} row
 * @returns {PartialPosition | null}
 */
function parseUsRow(row) {
  const ticker = row[1]?.trim();
  if (!ticker) return null;
  const value  = parseNum(row[16]);
  const pnl    = parseNum(row[18]);
  const pnlPct = (value != null && pnl != null && value - pnl !== 0)
    ? (pnl / (value - pnl)) * 100 : null;
  return { ticker, shares: parseNum(row[4]), avgCost: parseNum(row[7]), price: parseNum(row[10]),
           value, dayCh: null, dayPct: null, pnl, pnlPct };
}

/**
 * @param {Array<string>} row
 * @returns {PartialPosition | null}
 */
function parseFundRow(row) {
  const rawName = row[2]?.trim();
  if (!rawName) return null;
  const name   = normalizeStr(rawName);
  const symbol = fundSymbolFromName(name);
  if (!symbol) return null;
  const value = parseNum(row[12]);
  const pnl   = parseNum(row[13]);
  const cost   = (value != null && pnl != null) ? value - pnl : null;
  const pnlPct = (cost != null && cost !== 0) ? pnl / cost * 100 : null;
  const sharesRaw = parseNum(row[7]);
  const shares = sharesRaw != null ? Math.round(sharesRaw / 10000 * 10000) / 10000 : null;
  return { symbol, price: parseNum(row[5]), shares,
           avgCost: parseNum(row[11]), value, pnl, pnlPct };
}

export { normalizeStr, parseCsvText, parseNum, detectCsvType, parseJpRow, parseUsRow, parseFundRow };
