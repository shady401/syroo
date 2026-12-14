// Vercel Serverless Function — POST /api/signup
// Creates a pre-confirmed Supabase user via the Admin Auth API when
// SUPABASE_SERVICE_ROLE_KEY is configured, so new accounts require zero email
// verification and never trigger confirmation emails.
// If SUPABASE_SERVICE_ROLE_KEY is not set, returns { fallback: true } so the
// client falls back cleanly to standard supabase.auth.signUp().

export const config = { runtime: "nodejs" };

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DICEBEAR_STYLES = [
  "bottts-neutral",
  "adventurer-neutral",
  "thumbs",
  "notionists-neutral",
  "shapes",
  "fun-emoji",
  "lorelei-neutral",
  "pixel-art-neutral",
  "avataaars-neutral",
  "identicon",
];

interface SignupBody {
  full_name?: unknown;
  username?: unknown;
  email?: unknown;
  password?: unknown;
  avatar_url?: unknown;
}

function buildFallbackAvatarUrl(username: string): string {
  const style = DICEBEAR_STYLES[Math.floor(Math.random() * DICEBEAR_STYLES.length)];
  const entropy = Math.random().toString(36).slice(2, 8);
  const seed = encodeURIComponent(`${username}-${entropy}`);
  return `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}`;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").trim().replace(/\/$/, "");
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    res.status(200).json({ ok: false, fallback: true });
    return;
  }

  let body: SignupBody;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body ?? {});
  } catch {
    res.status(400).json({ error: "Invalid JSON body" });
    return;
  }

  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const username = typeof body.username === "string" ? body.username.trim().replace(/^@+/, "").toLowerCase() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const rawAvatarUrl = typeof body.avatar_url === "string" ? body.avatar_url.trim() : "";
  const avatarUrl =
    rawAvatarUrl.length <= 500 && /^https:\/\//i.test(rawAvatarUrl)
      ? rawAvatarUrl
      : buildFallbackAvatarUrl(username || "syroo");

  if (fullName.length < 2 || fullName.length > 40) {
    res.status(400).json({ error: "Enter your full name (2–40 characters)." });
    return;
  }
  if (!USERNAME_REGEX.test(username)) {
    res.status(400).json({ error: "Username must be 3–24 characters using letters, numbers, or underscores." });
    return;
  }
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: "Password must be at least 6 characters." });
    return;
  }

  try {
    // Check username availability first
    const checkRes = await fetch(`${supabaseUrl}/rest/v1/rpc/resolve_login_email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({ p_identifier: username }),
      signal: AbortSignal.timeout(8000),
    });

    if (checkRes.ok) {
      const existing = await checkRes.json().catch(() => null);
      if (existing) {
        res.status(409).json({ error: "That username is already taken." });
        return;
      }
    }

    // Create user pre-confirmed via Supabase Auth Admin API
    const createRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          username,
          full_name: fullName,
          avatar_url: avatarUrl,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!createRes.ok) {
      const errJson = (await createRes.json().catch(() => ({}))) as { msg?: string; message?: string; error_description?: string };
      const rawMsg = errJson.msg || errJson.message || errJson.error_description || "";
      const lower = rawMsg.toLowerCase();
      if (lower.includes("already") || lower.includes("exists") || lower.includes("registered")) {
        res.status(409).json({ error: "An account with that email already exists." });
        return;
      }
      res.status(400).json({ error: rawMsg || "Could not create account." });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("[api/signup] Failed:", err);
    res.status(500).json({ error: "Sign up failed. Please try again." });
  }
}
