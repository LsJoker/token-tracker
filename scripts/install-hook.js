#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawnSync } = require("child_process");

const PLUGIN_KEY = 'plugins."token-tracker@zql-local"';
const codexHome = path.join(os.homedir(), ".codex");
const configFile = path.join(codexHome, "config.toml");
const repoRoot = path.resolve(__dirname, "../../..");

function ensureTomlSection(content, sectionName, key, value) {
  const sectionPattern = new RegExp(`^\\[${escapeRegExp(sectionName)}\\]\\s*$`, "m");
  const keyPattern = new RegExp(`^${escapeRegExp(key)}\\s*=\\s*(.+)\\s*$`, "m");

  if (sectionPattern.test(content)) {
    const sectionStart = content.search(sectionPattern);
    const afterSection = content.slice(sectionStart);
    const nextSectionMatch = afterSection.slice(1).match(/\n\[[^\]]+\]/);
    const sectionEnd =
      nextSectionMatch && Number.isFinite(nextSectionMatch.index)
        ? sectionStart + 1 + nextSectionMatch.index
        : content.length;
    const sectionContent = content.slice(sectionStart, sectionEnd);

    if (keyPattern.test(sectionContent)) {
      return content.replace(
        new RegExp(
          `(^\\[${escapeRegExp(sectionName)}\\]\\s*$[\\s\\S]*?)^${escapeRegExp(key)}\\s*=\\s*.+$`,
          "m"
        ),
        `$1${key} = ${value}`
      );
    }

    return `${content.slice(0, sectionEnd).trimEnd()}\n${key} = ${value}\n${content.slice(sectionEnd)}`;
  }

  return `${content.trimEnd()}\n\n[${sectionName}]\n${key} = ${value}\n`;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ensurePluginEnabled() {
  let content = "";
  if (fs.existsSync(configFile)) content = fs.readFileSync(configFile, "utf-8");
  content = ensureTomlSection(content, PLUGIN_KEY, "enabled", "true");
  fs.writeFileSync(configFile, content, "utf-8");
}

function enableHooksFeature() {
  let content = "";
  if (fs.existsSync(configFile)) content = fs.readFileSync(configFile, "utf-8");
  content = ensureTomlSection(content, "features", "codex_hooks", "true");
  fs.writeFileSync(configFile, content, "utf-8");
}

function addMarketplace() {
  const result = spawnSync("codex", ["plugin", "marketplace", "add", repoRoot], {
    cwd: repoRoot,
    encoding: "utf-8"
  });

  if (result.error) {
    console.warn(`Failed to add Codex marketplace: ${result.error.message}`);
    return;
  }

  if (result.status !== 0) {
    const stderr = String(result.stderr || "").trim();
    const stdout = String(result.stdout || "").trim();
    const message = stderr || stdout;
    if (message) console.warn(`Marketplace add returned non-zero: ${message}`);
  }
}

addMarketplace();
ensurePluginEnabled();
enableHooksFeature();
console.log("Installed token-tracker plugin.");
console.log(`Marketplace source: ${repoRoot}`);
console.log(`Ensured [${PLUGIN_KEY}] enabled = true in: ${configFile}`);
console.log(`Ensured features.codex_hooks = true in: ${configFile}`);
console.log("Stop hook is loaded from .codeX/token-tracker/hooks.json via the plugin manifest.");
