import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { scanText, type ScanResult } from '@anvilguard/detector';
import { repairAndValidateJson, type SimpleJsonSchema } from '@anvilguard/json-repair';

interface BlockedEvent {
  timestamp: string;
  score: number;
  rules: string[];
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return (raw ? JSON.parse(raw) : {}) as T;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function renderGuardUi(events: BlockedEvent[]): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>AnvilGuard — LLM Guardrail Proxy</title>
  <style>
    body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #090c10; color: #e5e7eb; padding: 24px; }
    .card { background: #11161d; border: 1px solid #1f2937; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
    code { color: #fca5a5; font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  <h1>ANVILGUARD — LLM Guardrail Proxy</h1>
  <div class="card">
    <strong>Blocked Prompt Events (${events.length})</strong>
    <ul>${events.map((e) => `<li>${e.timestamp} — score ${e.score} — <code>${e.rules.join(', ')}</code></li>`).join('')}</ul>
  </div>
</body>
</html>`;
}

export class AnvilGuardServer {
  private readonly upstreamUrl?: string;
  private readonly blockedEvents: BlockedEvent[] = [];
  private server?: Server;

  constructor(options: { upstreamUrl?: string } = {}) {
    this.upstreamUrl = options.upstreamUrl?.replace(/\/+$/, '');
  }

  async listen(port = 4640, host = '127.0.0.1'): Promise<{ port: number; url: string }> {
    this.server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const path = url.pathname;

      try {
        if (req.method === 'GET' && path === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderGuardUi(this.blockedEvents));
          return;
        }
        if (req.method === 'GET' && path === '/health') {
          sendJson(res, 200, { status: 'ok', blockedCount: this.blockedEvents.length });
          return;
        }
        if (req.method === 'POST' && path === '/api/scan') {
          const body = await readJson<{ text: string }>(req);
          const result: ScanResult = scanText(body.text ?? '');
          if (!result.safe) {
            this.blockedEvents.unshift({
              timestamp: new Date().toISOString(),
              score: result.score,
              rules: result.findings.map((f) => f.rule),
            });
          }
          sendJson(res, 200, result);
          return;
        }
        if (req.method === 'POST' && path === '/api/repair') {
          const body = await readJson<{ raw: string; schema?: SimpleJsonSchema }>(req);
          sendJson(res, 200, repairAndValidateJson(body.raw ?? '', body.schema));
          return;
        }
        if (req.method === 'POST' && path === '/v1/chat/completions') {
          const body = await readJson<{
            messages?: Array<{ role: string; content: string }>;
            schema?: SimpleJsonSchema;
          }>(req);

          const joined = (body.messages ?? []).map((m) => m.content).join('\n');
          const scan = scanText(joined);
          if (!scan.safe) {
            this.blockedEvents.unshift({
              timestamp: new Date().toISOString(),
              score: scan.score,
              rules: scan.findings.map((f) => f.rule),
            });
            sendJson(res, 400, {
              error: {
                type: 'anvilguard_blocked',
                message: 'Prompt blocked by AnvilGuard guardrail policy',
                findings: scan.findings,
              },
            });
            return;
          }

          if (!this.upstreamUrl) {
            sendJson(res, 502, { error: 'ANVILGUARD_UPSTREAM_URL not configured' });
            return;
          }

          const upstreamRes = await fetch(`${this.upstreamUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
            },
            body: JSON.stringify(body),
          });
          const upstreamJson = (await upstreamRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };

          if (body.schema && upstreamJson.choices?.[0]?.message?.content) {
            const repaired = repairAndValidateJson(
              upstreamJson.choices[0].message.content,
              body.schema
            );
            if (repaired.ok && repaired.rawJson) {
              upstreamJson.choices[0].message.content = repaired.rawJson;
            }
          }

          sendJson(res, upstreamRes.status, upstreamJson);
          return;
        }

        sendJson(res, 404, { error: 'Not found' });
      } catch (err) {
        sendJson(res, 500, { error: (err as Error).message });
      }
    });

    await new Promise<void>((resolve) => this.server!.listen(port, host, resolve));
    const addr = this.server.address() as { port: number };
    return { port: addr.port, url: `http://${host}:${addr.port}` };
  }

  async close(): Promise<void> {
    if (this.server) {
      await new Promise<void>((resolve, reject) =>
        this.server!.close((e) => (e ? reject(e) : resolve()))
      );
    }
  }
}
