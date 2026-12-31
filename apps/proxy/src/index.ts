import { AnvilGuardServer } from './server.ts';

const server = new AnvilGuardServer({ upstreamUrl: process.env.ANVILGUARD_UPSTREAM_URL });
const { url } = await server.listen(Number(process.env.PORT ?? 4640), process.env.HOST ?? '127.0.0.1');
console.log(`[anvilguard] Guardrail proxy listening on ${url}`);
