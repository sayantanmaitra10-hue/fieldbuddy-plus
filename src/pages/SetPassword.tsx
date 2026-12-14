import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export default function SetPassword() {
  const { updatePassword } = useAuth();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let mounted = true;
    const url = new URL(window.location.href);
    const flow = url.searchParams.get("flow");
    const code = url.searchParams.get("code");
    const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
    const isRecoveryHash = hashParams.get("type") === "recovery" && Boolean(hashParams.get("access_token"));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session && mounted) {
        setReady(true);
        setChecking(false);
        setError("");
      }
    });

    async function prepareRecoverySession() {
      if (flow !== "recovery") {
        if (mounted) {
          setError("This password reset link is not valid. Request a new link from the sign-in page.");
          setChecking(false);
        }
        return;
      }

      if (code) {
        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (!mounted) return;
        if (exchangeError || !data.session) {
          setError(exchangeError?.message ?? "This password reset link is invalid or has expired. Request a new one.");
          setChecking(false);
          return;
        }
        setReady(true);
        setChecking(false);
        window.history.replaceState({}, document.title, "/set-password?flow=recovery");
        return;
      }

      if (isRecoveryHash) {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (!mounted) return;
        if (!sessionError && data.session) {
          setReady(true);
          setChecking(false);
          return;
        }
      }

      if (mounted) {
        setError("This password reset link is invalid, expired, or already used. Return to sign in and request a new link only when ready.");
        setChecking(false);
      }
    }

    void prepareRecoverySession();
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      await updatePassword(password);
      setNotice("Your password has been updated successfully.");
      navigate("/app", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update the password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-sm">
        <Link to="/" className="text-sm font-semibold text-primary">FieldBuddy Plus</Link>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Create a new password</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose a new password for your FieldBuddy account.
        </p>

        {checking && (
          <p role="status" className="mt-6 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Verifying your password reset link…
          </p>
        )}

        {!checking && !ready && (
          <div className="mt-6 space-y-4">
            {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            <Link to="/login" className="block text-center text-sm font-medium text-primary hover:underline">
              Return to sign in
            </Link>
          </div>
        )}

        {ready && (
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">
              New password
              <input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2.5 font-normal outline-none focus:ring-2 focus:ring-primary"
              />
              <span className="block text-xs font-normal text-muted-foreground">Use at least 8 characters.</span>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Confirm new password
              <input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="w-full rounded-lg border bg-background px-3 py-2.5 font-normal outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
            {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{notice}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {busy ? "Updating password…" : "Update password"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
