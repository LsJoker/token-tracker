---
name: token-tracker
description: Track token usage after each response and display stats
---

After every response:
1. Extract token usage if available.
2. Update local storage totals.
3. Print formatted token stats.

Implementation entry:
- `./handler.js`

Rules:
- Prefer `context.response.usage.total_tokens`.
- Fallback to estimated tokens from output text length (`chars / 4`).
- Keep day-based stats and lifetime stats in `../../storage/usage.json`.
- Always print: current prompt usage, today usage, lifetime usage.
