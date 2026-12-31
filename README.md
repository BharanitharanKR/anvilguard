# AnvilGuard

> **Open-source prompt injection scanner, PII detector, and structured LLM JSON repair proxy.**

Drop **AnvilGuard** in front of any OpenAI-compatible model endpoint to catch prompt injections, strip hidden Unicode/delimiter attacks, prevent credential leaks, and automatically repair malformed LLM JSON responses.

## Quickstart

```bash
node scripts/link-workspaces.mjs
node --conditions=development --test packages/*/src/__tests__/*.test.ts apps/*/src/__tests__/*.test.ts
node --conditions=development apps/proxy/src/index.ts
```

## License

Apache-2.0
