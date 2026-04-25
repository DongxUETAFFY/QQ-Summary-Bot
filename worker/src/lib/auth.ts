import type { Env } from "../types";

export function requireAgentAuth(request: Request, env: Env): Response | null {
  const token = request.headers.get("x-agent-token");
  if (!token || token !== env.AGENT_TOKEN) {
    return json({ error: "unauthorized" }, 401);
  }
  return null;
}

export function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8"
    }
  });
}

