#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const os = require("os");

const STATUS = "token-tracker";
const PLUGIN_KEY = 'plugins."token-tracker@zql-local"';
const hooksFile = path.join(os.homedir(), ".codex", "hooks.json");
const configFile = path.join(os.homedir(), ".codex", "config.toml");

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function disablePlugin() {
  if (!fs.existsSync(configFile)) {
    console.log("No ~/.codex/config.toml, skip disabling plugin.");
    return;
  }

  const content = fs.readFileSync(configFile, "utf-8");
  const sectionPattern = new RegExp(
    `(^\\[${escapeRegExp(PLUGIN_KEY)}\\]\\s*$[\\s\\S]*?)^enabled\\s*=\\s*.+$`,
    "m"
  );

  if (!sectionPattern.test(content)) {
    console.log(`No [${PLUGIN_KEY}] block, skip disabling plugin.`);
    return;
  }

  const next = content.replace(sectionPattern, `$1enabled = false`);
  fs.writeFileSync(configFile, next, "utf-8");
  console.log(`Disabled [${PLUGIN_KEY}] in ${configFile}.`);
}

if (!fs.existsSync(hooksFile)) {
  disablePlugin();
  console.log("No ~/.codex/hooks.json, no legacy hook cleanup needed.");
  process.exit(0);
}

const payload = JSON.parse(fs.readFileSync(hooksFile, "utf-8"));
if (!payload.hooks || typeof payload.hooks !== "object") {
  disablePlugin();
  console.log("No hooks block, no legacy hook cleanup needed.");
  process.exit(0);
}

const current = Array.isArray(payload.hooks.Stop) ? payload.hooks.Stop : [];
payload.hooks.Stop = current.filter((group) => {
  const hooks = Array.isArray(group?.hooks) ? group.hooks : [];
  return !hooks.some((h) =>
    h?.statusMessage === STATUS || String(h?.command || "").includes("stop-hook.js")
  );
});

fs.writeFileSync(hooksFile, `${JSON.stringify(payload, null, 2)}\n`, "utf-8");
disablePlugin();
console.log("Removed legacy token-tracker stop hook entries.");
