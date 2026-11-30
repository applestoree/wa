import { McpServer, WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/server@2.4.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@4.6.7";

const GRAPH_HOST = "graph.facebook.com";
const MAX_BYTES = 1_000_000;

function admin() {
  const url = Deno.env.get("SUPABASE_URL");
  const secretMap = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const key = secretMap.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase server credentials are unavailable.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function placeholders(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === "string") for (const m of value.matchAll(/\{\{([^{}]+)\}\}/g)) {
    if (!/access.?token|app.?secret|verify.?token/i.test(m[1])) found.add(m[1].trim());
  }
  else if (Array.isArray(value)) value.forEach(v => placeholders(v, found));
  else if (value && typeof value === "object") Object.values(value).forEach(v => placeholders(v, found));
  return found;
}

function resolve(value: unknown, vars: Record<string, unknown>, token: string): unknown {
  if (Array.isArray(value)) return value.map(v => resolve(v, vars, token));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, resolve(v, vars, token)]));
  if (typeof value !== "string") return value;
  const one = (n: string): unknown => {
    n = n.trim();
    if (/^(user-)?access-token$|^authorization$/i.test(n)) return token;
    if (/^app-secret$/i.test(n)) throw new Error("App Secret is not a valid Graph API request variable.");
    if (!(n in vars)) throw new Error(`Missing required variable: ${n}`);
    return vars[n];
  };
  const exact = value.match(/^\{\{([^{}]+)\}\}$/);
  if (exact) return one(exact[1]);
  return value.replace(/\{\{([^{}]+)\}\}/g, (_m,n) => {
    const v = one(n);
    if (v === null || v === undefined || typeof v === "object") throw new Error(`Variable ${n} must be scalar in URL text.`);
    return String(v);
  });
}

function checkedUrl(raw: unknown): URL {
  if (typeof raw !== "string" || raw.length > 2048) throw new Error("Invalid request URL.");
  const u = new URL(raw);
  if (u.protocol !== "https:" || u.hostname !== GRAPH_HOST || u.port || u.username || u.password || u.hash) throw new Error("Only HTTPS graph.facebook.com URLs are allowed.");
  if (!/^\/v\d+\.\d+\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+){0,3}\/?$/.test(u.pathname)) throw new Error("Graph API path is not in the approved pattern.");
  return u;
}

async function listRequests(collection?: string) {
  let q = admin().from("api_requests").select("id,name,collection,request,params,headers,setting").order("collection").order("name").limit(200);
  if (collection) q = q.eq("collection", collection);
  const { data, error } = await q;
  if (error) throw new Error("Could not read public.api_requests.");
  return (data ?? []).map((r: any) => ({
    request_id: r.id, name: r.name, collection: r.collection,
    method: String(r.request?.method ?? "UNKNOWN").toUpperCase(),
    endpoint: typeof r.request?.url === "string" ? r.request.url.replace(/\{\{[^{}]+\}\}/g, "{{variable}}") : null,
    required_variables: [...placeholders({ url: r.request?.url, body: r.request?.body, params: r.params })].sort(),
    verification_status: r.setting?.verification_status ?? r.setting?.status ?? null,
  }));
}

async function executeRequest(id: string, vars: Record<string, unknown>) {
  const { data: row, error } = await admin().from("api_requests").select("id,name,request,headers").eq("id", id).maybeSingle();
  if (error || !row) throw new Error("Request ID not found in public.api_requests.");
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  if (!token) throw new Error("WHATSAPP_ACCESS_TOKEN is not configured in Supabase Secrets.");
  const req = row.request ?? {};
  const method = String(req.method ?? "").toUpperCase();
  if (!["GET", "POST", "DELETE"].includes(method)) throw new Error("HTTP method is not allowed.");
  const url = checkedUrl(resolve(req.url, vars, token));
  const body = req.body == null ? undefined : resolve(req.body, vars, token);
  if ((method === "GET" || method === "DELETE") && body && typeof body === "object" && Object.keys(body).length) throw new Error(`${method} body is not supported.`);
  const headers = new Headers({ Authorization: `Bearer ${token}`, Accept: "application/json" });
  if (method === "POST") headers.set("Content-Type", "application/json");
  const response = await fetch(url, { method, headers, body: method === "POST" && body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined, redirect: "error", signal: AbortSignal.timeout(25000) });
  const reader = response.body?.getReader();
  let text = "";
  if (reader) {
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > MAX_BYTES) { await reader.cancel(); throw new Error("Meta response exceeds 1 MB."); } chunks.push(value); }
    const bytes = new Uint8Array(size); let at = 0; for (const c of chunks) { bytes.set(c,at); at += c.length; }
    text = new TextDecoder().decode(bytes);
  }
  let payload: unknown = text;
  if (text) try { payload = JSON.parse(text); } catch { /* text response */ }
  const redact = (v: any): any => typeof v === "string" ? v.split(token).join("[REDACTED]") : Array.isArray(v) ? v.map(redact) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k,x]) => [k,redact(x)])) : v;
  payload = redact(payload);
  return { success: response.ok, request_id: row.id, request_name: row.name, http_status: response.status, response: payload, error: response.ok ? null : (payload as any)?.error ?? payload };
}

function server() {
  const s = new McpServer({ name: "whatsapp-api-request-engine", version: "1.0.0" }, { capabilities: { tools: {} } });
  s.registerTool("list_requests", { title: "List WhatsApp API Requests", description: "Read the live public.api_requests catalog. Does not execute Meta requests.", inputSchema: { collection: z.string().optional() }, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } }, async ({collection}) => {
    try { const requests = await listRequests(collection); return { content: [{type:"text",text:JSON.stringify({count:requests.length,requests})}] }; }
    catch (e) { return { content: [{type:"text",text:e instanceof Error ? e.message : "Catalog read failed."}], isError:true }; }
  });
  s.registerTool("execute_request", { title: "Execute WhatsApp API Request", description: "Execute one selected catalog request against Meta Graph API. This can send messages or change Meta state; obtain explicit user confirmation before calling.", inputSchema: { request_id: z.string().uuid(), variables: z.record(z.string(),z.unknown()).default({}) }, annotations: { readOnlyHint:false, destructiveHint:true, openWorldHint:true } }, async ({request_id,variables}) => {
    try { const result = await executeRequest(request_id, variables as Record<string,unknown>); return { content:[{type:"text",text:JSON.stringify(result)}], structuredContent:result }; }
    catch (e) { return { content:[{type:"text",text:e instanceof Error ? e.message : "Request failed."}], isError:true }; }
  });
  return s;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type, accept, mcp-protocol-version, last-event-id","Access-Control-Allow-Methods":"GET, POST, DELETE, OPTIONS"}});
  if (!["GET","POST","DELETE"].includes(req.method)) return Response.json({error:"Method not allowed."},{status:405});
  const s = server();
  const transport = new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  try { await s.connect(transport); return await transport.handleRequest(req); }
  catch { try { await transport.close(); } catch {} try { await s.close(); } catch {} return Response.json({error:"MCP request failed."},{status:500}); }
});
