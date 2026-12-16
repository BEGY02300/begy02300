// begy-profile-sync — reçoit les webhooks GitHub des dépôts publics de BEGY02300
// et lance immédiatement le workflow de régénération du profil
// (.github/workflows/update-profile.yml), au lieu d'attendre le cron quotidien.
//
// Secrets (jamais dans le code, posés via `wrangler secret put`) :
//   GITHUB_WEBHOOK_SECRET        : secret partagé des 5 webhooks historiques.
//   GITHUB_WEBHOOK_SECRET_TERMUX : secret dédié au webhook termux-data-widget.
//   GH_DISPATCH_TOKEN            : jeton GitHub limité au dépôt begy02300,
//                                  permission Actions en lecture/écriture.

const DEFAULT_ALLOWED_REPOS = [
  "begy02300/begy02300",
  "begy02300/pixel-lab-snt",
  "begy02300/deporte-motor",
  "begy02300/github-desk",
  "begy02300/adb-toolkit",
  "begy02300/termux-data-widget",
];

function allowedRepos(env) {
  const raw = env.ALLOWED_REPOS;
  const list = raw
    ? raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    : DEFAULT_ALLOWED_REPOS;
  return new Set(list);
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

// Compare la signature X-Hub-Signature-256 au HMAC-SHA256 du corps brut,
// en temps constant (crypto.subtle.verify).
export async function verifySignature(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader || !/^sha256=[0-9a-f]{64}$/i.test(signatureHeader)) {
    return false;
  }
  const expected = hexToBytes(signatureHeader.slice("sha256=".length).toLowerCase());
  if (expected.length !== 32) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    return await crypto.subtle.verify(
      "HMAC",
      key,
      expected,
      new TextEncoder().encode(rawBody)
    );
  } catch {
    return false;
  }
}

// Décide si l'événement doit déclencher une régénération.
// Retourne { dispatch: true, reason } ou { dispatch: false, reason }.
export function shouldDispatch(eventType, payload) {
  const sender = payload?.sender?.login || "";
  // Anti-boucle : le commit automatique du workflow ne doit pas se redéclencher.
  if (sender === "github-actions[bot]" || sender.endsWith("[bot]")) {
    return { dispatch: false, reason: "bot-sender" };
  }

  switch (eventType) {
    case "ping":
      return { dispatch: false, reason: "ping" };

    case "push": {
      const pusher = payload?.pusher?.name || "";
      if (pusher === "github-actions[bot]") return { dispatch: false, reason: "bot-pusher" };
      const defaultBranch = payload?.repository?.default_branch || "main";
      if (payload?.ref !== `refs/heads/${defaultBranch}`) {
        return { dispatch: false, reason: "non-default-branch" };
      }
      const commits = Array.isArray(payload.commits) ? payload.commits : [];
      if (
        commits.length > 0 &&
        commits.every((c) => (c.author?.username || "") === "github-actions[bot]")
      ) {
        return { dispatch: false, reason: "bot-commits" };
      }
      return { dispatch: true, reason: "push" };
    }

    case "star":
      return payload?.action === "created" || payload?.action === "deleted"
        ? { dispatch: true, reason: `star-${payload.action}` }
        : { dispatch: false, reason: "star-other-action" };

    case "repository":
      return ["edited", "renamed", "archived", "unarchived", "public"].includes(payload?.action)
        ? { dispatch: true, reason: `repository-${payload.action}` }
        : { dispatch: false, reason: "repository-other-action" };

    case "release":
      return ["published", "edited", "prereleased", "released"].includes(payload?.action)
        ? { dispatch: true, reason: `release-${payload.action}` }
        : { dispatch: false, reason: "release-other-action" };

    default:
      return { dispatch: false, reason: "unsupported-event" };
  }
}

async function dispatchWorkflow(env, { sourceRepo, eventType, sender }) {
  const repo = env.GH_DISPATCH_REPO || "BEGY02300/begy02300";
  const workflow = env.GH_DISPATCH_WORKFLOW || "update-profile.yml";
  const ref = env.GH_DISPATCH_REF || "main";
  const response = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "begy02300-profile-sync (Cloudflare Worker)",
      },
      body: JSON.stringify({
        ref,
        inputs: {
          source_repo: sourceRepo,
          event_type: eventType,
          sender,
        },
      }),
    }
  );
  return response;
}

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return json({ service: "begy-profile-sync", status: "ok" }, 200);
    }
    if (request.method !== "POST" || url.pathname !== "/github") {
      return json({ error: "Not found" }, 404);
    }

    const rawBody = await request.text();
    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }

    const signature = request.headers.get("X-Hub-Signature-256") || "";
    const fullName = (payload?.repository?.full_name || "").toLowerCase();
    // Le dépôt ajouté après l'installation initiale utilise un secret dédié :
    // son webhook peut être branché sans remplacer le secret partagé des autres.
    const secrets = fullName === "begy02300/termux-data-widget"
      ? [env.GITHUB_WEBHOOK_SECRET_TERMUX].filter(Boolean)
      : [env.GITHUB_WEBHOOK_SECRET].filter(Boolean);
    let validSignature = false;
    for (const secret of secrets) {
      if (await verifySignature(rawBody, signature, secret)) { validSignature = true; break; }
    }
    if (!validSignature) return json({ error: "Invalid signature" }, 401);

    const eventType = request.headers.get("X-GitHub-Event") || "";
    if (!fullName || !allowedRepos(env).has(fullName)) {
      return json({ dispatched: false, reason: "repo-not-allowed" }, 200);
    }

    const decision = shouldDispatch(eventType, payload);
    if (!decision.dispatch) {
      return json({ dispatched: false, reason: decision.reason }, 200, {
        "X-Profile-Sync": decision.reason,
      });
    }

    if (!env.GH_DISPATCH_TOKEN) {
      return json({ dispatched: false, reason: "dispatch-token-missing" }, 503);
    }

    const sourceRepo = payload.repository.full_name;
    const sender = payload?.sender?.login || "";
    let upstream;
    try {
      upstream = await dispatchWorkflow(env, {
        sourceRepo,
        eventType: `${eventType}:${decision.reason}`,
        sender,
      });
    } catch {
      return json({ dispatched: false, reason: "dispatch-network-error" }, 502);
    }

    if (!upstream.ok) {
      return json(
        { dispatched: false, reason: "dispatch-failed", status: upstream.status },
        502
      );
    }

    return json(
      { dispatched: true, sourceRepo, eventType },
      202,
      { "X-Profile-Sync": decision.reason }
    );
  },
};
