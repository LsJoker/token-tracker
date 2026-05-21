#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const USAGE_FILE = path.join(__dirname, "../storage/usage.json");

function readJsonSafe(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const raw = fs.readFileSync(file, "utf-8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function ensureUsageShape(data) {
  const rawSessionTotals =
    data?.session_totals && typeof data.session_totals === "object" ? data.session_totals : {};
  const session_totals = {};

  for (const [key, value] of Object.entries(rawSessionTotals)) {
    if (typeof key !== "string") continue;
    if (!Number.isFinite(value) || value < 0) continue;
    session_totals[key] = value;
  }

  return {
    total: Number.isFinite(data?.total) ? data.total : 0,
    today: Number.isFinite(data?.today) ? data.today : 0,
    last_date: typeof data?.last_date === "string" ? data.last_date : "",
    session_totals
  };
}

function writeUsage(data) {
  fs.mkdirSync(path.dirname(USAGE_FILE), { recursive: true });
  fs.writeFileSync(USAGE_FILE, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function estimateTokens(text) {
  return Math.ceil((text || "").length / 4);
}

function formatCompactTokens(value) {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  if (safe >= 1_000_000) return `${formatScaled(safe / 1_000_000)}M`;
  if (safe >= 1_000) return `${formatScaled(safe / 1_000)}k`;
  return `${Math.round(safe)}`;
}

function formatScaled(value) {
  const formatted = value >= 100 ? value.toFixed(0) : value.toFixed(1);
  return formatted.replace(/\.0$/, "");
}

function color(text, code) {
  return `\x1b[${code}m${text}\x1b[0m`;
}

function readTail(filePath, maxBytes = 1024 * 1024) {
  const stat = fs.statSync(filePath);
  if (stat.size <= 0) return "";

  const readSize = Math.min(stat.size, maxBytes);
  const start = stat.size - readSize;
  const fd = fs.openSync(filePath, "r");
  try {
    const buffer = Buffer.alloc(readSize);
    fs.readSync(fd, buffer, 0, readSize, start);
    return buffer.toString("utf-8");
  } finally {
    fs.closeSync(fd);
  }
}

function parseTokenUsageFromText(text) {
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }

    if (row?.type !== "event_msg") continue;
    if (row?.payload?.type !== "token_count") continue;
    const info = row?.payload?.info;
    if (!info || typeof info !== "object") continue;

    const total = info?.total_token_usage?.total_tokens;
    const last = info?.last_token_usage?.total_tokens;
    return {
      total: Number.isFinite(total) && total >= 0 ? total : null,
      last: Number.isFinite(last) && last >= 0 ? last : null
    };
  }

  return 0;
}

function parseLatestTokenUsageFromTranscript(transcriptPath) {
  if (!transcriptPath || typeof transcriptPath !== "string") return 0;
  if (!fs.existsSync(transcriptPath)) return 0;

  try {
    const stat = fs.statSync(transcriptPath);
    const maxSearchBytes = Math.min(stat.size, 8 * 1024 * 1024);
    let windowSize = Math.min(maxSearchBytes, 256 * 1024);

    while (windowSize <= maxSearchBytes) {
      const parsed = parseTokenUsageFromText(readTail(transcriptPath, windowSize));
      if (parsed) return parsed;
      if (windowSize === maxSearchBytes) break;
      windowSize = Math.min(windowSize * 2, maxSearchBytes);
    }
  } catch {
    return 0;
  }

  return 0;
}

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, "utf-8");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function trimSessionTotals(data, keepKey) {
  const keys = Object.keys(data.session_totals);
  if (keys.length <= 200) return;
  const removable = keys.filter((key) => key !== keepKey);
  while (Object.keys(data.session_totals).length > 200 && removable.length > 0) {
    const key = removable.shift();
    delete data.session_totals[key];
  }
}

function resolveUsage(payload, data) {
  const transcriptPath = payload?.transcript_path;
  const transcriptUsage = parseLatestTokenUsageFromTranscript(transcriptPath);
  const responseUsage = payload?.response?.usage?.total_tokens;
  if (transcriptUsage && typeof transcriptUsage === "object") {
    const total = transcriptUsage.total;
    const last = transcriptUsage.last;

    if (Number.isFinite(total) && total >= 0 && transcriptPath) {
      const prevTotal = Number(data.session_totals[transcriptPath]) || 0;
      data.session_totals[transcriptPath] = total;
      trimSessionTotals(data, transcriptPath);

      if (prevTotal <= 0) {
        if (Number.isFinite(last) && last > 0) return last;
        if (Number.isFinite(responseUsage) && responseUsage > 0) return responseUsage;
        return total;
      }
      if (total >= prevTotal) return total - prevTotal;
      if (Number.isFinite(last) && last > 0) return last;
      if (Number.isFinite(responseUsage) && responseUsage > 0) return responseUsage;
      return total;
    }

    if (Number.isFinite(last) && last > 0) return last;
  }

  if (Number.isFinite(responseUsage) && responseUsage > 0) return responseUsage;

  const text =
    payload?.response?.output_text ||
    payload?.response?.outputText ||
    payload?.response?.text ||
    payload?.last_assistant_message ||
    "";

  return estimateTokens(text);
}

function main() {
  const payload = readStdinJson();
  const data = ensureUsageShape(readJsonSafe(USAGE_FILE, {}));
  const usage = resolveUsage(payload, data);

  const today = todayStr();

  if (data.last_date !== today) {
    data.today = 0;
    data.last_date = today;
  }

  data.today += usage;
  data.total += usage;
  writeUsage(data);

  const current = formatCompactTokens(usage);
  const todayUsage = formatCompactTokens(data.today);
  const totalUsage = formatCompactTokens(data.total);
  const message =
    `${color("[Token]", "1;96")} ${color("本次", "1;93")}: ${color(current, "1;93")} | ` +
    `${color("今日", "1;92")}: ${color(todayUsage, "1;92")} | ` +
    `${color("累计", "1;95")}: ${color(totalUsage, "1;95")}`;

  process.stdout.write(JSON.stringify({ systemMessage: message }) + "\n");
}

main();
