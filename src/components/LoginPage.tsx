import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { getRandomAvatarUrl } from "@/lib/avatarApi";
import { demoSignIn, demoSignUp } from "@/lib/demoStore";
import { usePWAInstall } from "@/contexts/PWAContext";
import { Eye, EyeOff, ArrowRight, ShieldCheck, CheckCircle2, Download } from "lucide-react";

interface LoginPageProps {
  onLogin: () => void;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;

const LoginPage = ({ onLogin }: LoginPageProps) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [mode, setMode] = useState<"signin" | "signup">("signin");

  // Sign In fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Sign Up fields
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const switchMode = (next: "signin" | "signup") => {
    setMode(next);
    setError("");
    setNotice("");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setError("Enter your username or email and password.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      if (!isSupabaseConfigured) {
        const res = demoSignIn(trimmed, password);
        if (res.error) {
          setError(res.error);
          setLoading(false);
          return;
        }
        onLogin();
        return;
      }

      let resolvedEmail = trimmed.toLowerCase();

      if (!trimmed.includes("@")) {
        const cleanUsername = trimmed.replace(/^@+/, "").toLowerCase();
        const { data: emailFromRpc, error: rpcErr } = await supabase.rpc(
          "resolve_login_email",
          { p_identifier: cleanUsername }
        );
        if (rpcErr) {
          setError("Unable to look up username. Verify database setup or sign in with your email.");
          setLoading(false);
          return;
        }
        if (!emailFromRpc) {
          setError("Invalid username or password.");
          setLoading(false);
          return;
        }
        resolvedEmail = emailFromRpc;
      }

      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

      if (authErr) {
        setError(authErr.message || "Invalid credentials.");
        setLoading(false);
        return;
      }

      onLogin();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanUsername = username.trim().replace(/^@+/, "").toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) {
      setError("Enter your full name (at least 2 characters).");
      return;
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      setError("Username must be 3–24 characters using letters, numbers, or underscores.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (signupPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const randomAvatarUrl = getRandomAvatarUrl(cleanUsername);

      if (!isSupabaseConfigured) {
        const res = demoSignUp({
          full_name: cleanName,
          username: cleanUsername,
          email: cleanEmail,
          password: signupPassword,
          avatar_url: randomAvatarUrl,
        });
        if (res.error) {
          setError(res.error);
          setLoading(false);
          return;
        }
        onLogin();
        return;
      }

      // Check username availability
      const { data: existingEmail } = await supabase.rpc("resolve_login_email", {
        p_identifier: cleanUsername,
      });
      if (existingEmail) {
        setError("That username is already taken.");
        setLoading(false);
        return;
      }

      // 1. Try serverless instant signup (creates pre-confirmed account when SUPABASE_SERVICE_ROLE_KEY is configured)
      let createdViaServer = false;
      try {
        const apiRes = await fetch("/api/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: cleanName,
            username: cleanUsername,
            email: cleanEmail,
            password: signupPassword,
            avatar_url: randomAvatarUrl,
          }),
        });
        const apiData = await apiRes.json().catch(() => ({}));
        if (apiRes.ok && apiData?.ok) {
          createdViaServer = true;
        } else if (!apiData?.fallback && apiRes.status >= 400 && apiRes.status < 500 && apiData?.error) {
          setError(apiData.error);
          setLoading(false);
          return;
        }
      } catch {
        // Fall back to direct client signup below
      }

      if (createdViaServer) {
        const { error: loginErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: signupPassword,
        });
        if (loginErr) {
          setNotice("Account submitted for admin approval. Sign in to check your status.");
          setMode("signin");
          setIdentifier(cleanUsername);
          setLoading(false);
          return;
        }
        onLogin();
        return;
      }

      // 2. Standard client signup
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password: signupPassword,
        options: {
          data: {
            username: cleanUsername,
            full_name: cleanName,
            avatar_url: randomAvatarUrl,
          },
        },
      });

      if (signUpErr) {
        setError(signUpErr.message || "Could not create account.");
        setLoading(false);
        return;
      }

      if (data.session) {
        onLogin();
        return;
      }

      // 3. Auto-sign-in immediately so user lands on Pending Approval screen
      const { error: autoLoginErr } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: signupPassword,
      });

      if (!autoLoginErr) {
        onLogin();
        return;
      }

      setNotice(
        autoLoginErr.message?.toLowerCase().includes("confirm")
          ? "Account created! Confirm your email or ask the admin to approve your account."
          : autoLoginErr.message || "Account created and awaiting admin approval."
      );
      setMode("signin");
      setIdentifier(cleanUsername);
      setLoading(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign up failed.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-black text-white flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="seamless-pattern" />

      <div className="w-full max-w-[400px] relative z-10">
        {/* Brand header */}
        <div className="flex flex-col items-center text-center mb-8">
          <img
            src="/syroo-logo-full.svg"
            alt="Syroo"
            className="h-12 w-auto select-none mb-3.5"
            draggable={false}
          />
          <p className="text-sm text-neutral-400">
            Global, personal &amp; group messaging. Pure monochrome.
          </p>
        </div>

        {/* Auth card */}
        <div className="bg-[#0a0a0a] border border-white/15 rounded-2xl p-6 sm:p-7">
          {/* Segmented mode switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-white/10 mb-6">
            <button
              type="button"
              onClick={() => switchMode("signin")}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === "signin"
                  ? "bg-white text-black"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === "signup"
                  ? "bg-white text-black"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          {notice && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/20 text-xs text-white flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div
              className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400"
              role="alert"
            >
              {error}
            </div>
          )}

          {mode === "signin" ? (
            <form onSubmit={handleSignIn} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="signin-identifier"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Username or Email
                </label>
                <input
                  id="signin-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => { setIdentifier(e.target.value); setError(""); }}
                  placeholder="username or you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="signin-password"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signin-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(""); }}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 pr-11 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors p-1"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-white text-black font-semibold text-sm hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span>Signing in...</span>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-3.5" noValidate>
              <div>
                <label
                  htmlFor="signup-fullname"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="signup-fullname"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => { setFullName(e.target.value); setError(""); }}
                  placeholder="Alex Rivera"
                  maxLength={40}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="signup-username"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 text-sm select-none">
                    @
                  </span>
                  <input
                    id="signup-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""));
                      setError("");
                    }}
                    placeholder="alex_r"
                    maxLength={24}
                    className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Email
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  placeholder="alex@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="block text-xs font-medium text-neutral-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={signupPassword}
                    onChange={(e) => { setSignupPassword(e.target.value); setError(""); }}
                    placeholder="At least 6 characters"
                    className="w-full px-3.5 py-2.5 pr-11 rounded-xl bg-black border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors p-1"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 rounded-xl bg-white text-black font-semibold text-sm hover:bg-neutral-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span>Creating account...</span>
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-[11px] text-neutral-400 flex items-center justify-center gap-1.5 pt-1 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>New accounts require Admin approval before entering Syroo.</span>
              </p>
            </form>
          )}
        </div>

        {/* Public PWA Install Strip (accessible without login) */}
        {!isInstalled && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-[#0a0a0a]/90 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="Syroo"
                className="w-8 h-8 rounded-lg border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">Get the Syroo App</p>
                <p className="text-[11px] text-neutral-400 truncate">
                  Install without signing in
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isInstallable ? (
                <button
                  type="button"
                  data-testid="auth-pwa-install-btn"
                  onClick={() => void install()}
                  className="h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install</span>
                </button>
              ) : (
                <Link
                  to="/download"
                  data-testid="auth-download-app-link"
                  className="h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
