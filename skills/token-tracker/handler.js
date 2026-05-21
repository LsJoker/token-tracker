const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "../../storage/usage.json");

function ensureStorageDir() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
}

function load() {
  ensureStorageDir();
  if (!fs.existsSync(FILE)) {
    return { total: 0, today: 0, last_date: "", session_totals: {} };
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf-8"));
    const rawSessionTotals =
      parsed?.session_totals && typeof parsed.session_totals === "object" ? parsed.session_totals : {};
    const session_totals = {};

    for (const [key, value] of Object.entries(rawSessionTotals)) {
      if (typeof key !== "string") continue;
      if (!Number.isFinite(value) || value < 0) continue;
      session_totals[key] = value;
    }

    return {
      total: Number.isFinite(parsed.total) ? parsed.total : 0,
      today: Number.isFinite(parsed.today) ? parsed.today : 0,
      last_date: typeof parsed.last_date === "string" ? parsed.last_date : "",
      session_totals
    };
  } catch (_) {
    return { total: 0, today: 0, last_date: "", session_totals: {} };
  }
}

function save(data) {
  ensureStorageDir();
  fs.writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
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

function parseLatestTokenUsageFromTranscript(transcriptPath) {
  if (!transcriptPath || typeof transcriptPath !== "string") return 0;
  if (!fs.existsSync(transcriptPath)) return 0;

  try {
    const lines = fs.readFileSync(transcriptPath, "utf-8").split(/\r?\n/);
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
  } catch {
    return 0;
  }

  return 0;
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

module.exports = async function track(context = {}) {
  const data = load();
  let usage = 0;
  const transcriptPath = context?.transcript_path;
  const transcriptUsage = parseLatestTokenUsageFromTranscript(transcriptPath);
  const responseUsage = context.response?.usage?.total_tokens;

  if (transcriptUsage && typeof transcriptUsage === "object") {
    const total = transcriptUsage.total;
    const last = transcriptUsage.last;

    if (Number.isFinite(total) && total >= 0 && transcriptPath) {
      const prevTotal = Number(data.session_totals[transcriptPath]) || 0;
      data.session_totals[transcriptPath] = total;
      trimSessionTotals(data, transcriptPath);

      if (prevTotal <= 0) {
        usage =
          (Number.isFinite(last) && last > 0 && last) ||
          (Number.isFinite(responseUsage) && responseUsage > 0 && responseUsage) ||
          total;
      } else if (total >= prevTotal) {
        usage = total - prevTotal;
      } else {
        usage =
          (Number.isFinite(last) && last > 0 && last) ||
          (Number.isFinite(responseUsage) && responseUsage > 0 && responseUsage) ||
          total;
      }
    } else if (Number.isFinite(last) && last > 0) {
      usage = last;
    }
  }

  if (!usage && Number.isFinite(responseUsage) && responseUsage > 0) {
    usage = responseUsage;
  }

  if (!usage) {
    const text =
      context.response?.output_text ||
      context.response?.outputText ||
      context.response?.text ||
      "";
    usage = estimateTokens(text);
  }

  const today = todayStr();

  if (data.last_date !== today) {
    data.today = 0;
    data.last_date = today;
  }

  data.today += usage;
  data.total += usage;

  save(data);

  const current = formatCompactTokens(usage);
  const todayUsage = formatCompactTokens(data.today);
  const totalUsage = formatCompactTokens(data.total);
  console.log(
    `\n${color("📊 Token Usage", "1;96")}\n` +
    `${color("本次", "1;93")}：${color(current, "1;93")} tokens\n` +
    `${color("今日", "1;92")}：${color(todayUsage, "1;92")} tokens\n` +
    `${color("总计", "1;95")}：${color(totalUsage, "1;95")} tokens\n`
  );
};
