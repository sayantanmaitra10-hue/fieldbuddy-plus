import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export default function Login() {
  const { user, loading, signIn, signUp, requestPasswordReset } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!loading && user) return <Navigate to="/app" replace />;

  function changeMode(nextMode: "signin" | "signup" | "reset") {
    setMode(nextMode);
    setError("");
    setNotice("");
    setPassword("");
    setConfirmPassword("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "reset") {
        await requestPasswordReset(email);
        setNotice(`If an account exists for ${email.trim()}, a password reset link has been sent. Open the newest email and use the link once to choose a new password.`);
        setMode("signin");
      } else if (mode === "signin") {
        await signIn(email, password);
        navigate((location.state as { from?: string } | null)?.from ?? "/app", { replace: true });
      } else {
        if (displayName.trim().length < 2) {
          throw new Error("Enter your full name (at least 2 characters).");
        }
        if (password.length < 8) {
          throw new Error("Use a password with at least 8 characters.");
        }
        if (password !== confirmPassword) {
          throw new Error("The passwords do not match. Please check both fields.");
        }

        await signUp(email, password, displayName);
        setNotice(
          `Your account has been created. We sent one verification email to ${email.trim()}. Open that email and verify your address. FieldBuddy will return you to the app; if you are not already signed in, use the password you just created. Your organisation administrator must add your registered email before you can access the workspace. Adding you to the organisation will not send another email.`,
        );
        setMode("signin");
        setPassword("");
        setConfirmPassword("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-sm">
        <Link to="/" className="text-sm font-semibold text-primary">FieldBuddy Plus</Link>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">
          {mode === "signin" ? "Sign in to your workspace" : mode === "reset" ? "Reset your password" : "Create your employee account"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {mode === "signin"
            ? "Sign in with the work email and password you registered."
            : mode === "reset"
              ? "Enter your registered work email. We'll send one password reset link."
              : "Register once using your work email. You will create your password now."}
        </p>

        {mode === "signup" && (
          <p className="mt-4 rounded-lg bg-muted p-3 text-xs leading-5 text-muted-foreground">
            Registration sends one email to verify your work email address. You do not need a separate invitation or password-setup email.
          </p>
        )}
        {mode === "reset" && (
          <p className="mt-4 rounded-lg bg-muted p-3 text-xs leading-5 text-muted-foreground">
            To conserve email quota, request a reset only once. The link will return you to a page where you can create a new password.
          </p>
        )}

        {notice && (
          <p role="status" className="mt-4 rounded-lg bg-muted p-3 text-sm leading-5 text-muted-foreground">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          {mode === "signup" && (
            <label className="block space-y-1.5 text-sm font-medium">
              Full name
              <input
                required
                minLength={2}
                maxLength={120}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                className="w-full rounded-lg border bg-background px-3 py-2.5 font-normal outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
          )}
          <label className="block space-y-1.5 text-sm font-medium">
            Work email
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              className="w-full rounded-lg border bg-background px-3 py-2.5 font-normal outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
          {mode !== "reset" && <label className="block space-y-1.5 text-sm font-medium">
            {mode === "signin" ? "Password" : "Create password"}
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="w-full rounded-lg border bg-background px-3 py-2.5 font-normal outline-none focus:ring-2 focus:ring-primary"
            />
            {mode === "signup" && (
              <span className="block text-xs font-normal text-muted-foreground">Use at least 8 characters.</span>
            )}
          </label>}

          {mode === "signup" && (
            <label className="block space-y-1.5 text-sm font-medium">
              Confirm password
              <input
                required
                type="password"
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                className="w-full rounded-lg border bg-background px-3 py-2.5 font-normal outline-none focus:ring-2 focus:ring-primary"
              />
            </label>
          )}

          {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

          <button
            disabled={busy}
            type="submit"
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "reset" ? "Send reset link" : "Create account"}
          </button>
        </form>

        {mode === "signin" && (
          <p className="mt-4 text-center text-sm">
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => changeMode("reset")}>
              Forgot password?
            </button>
          </p>
        )}
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {mode === "signin" ? "New employee? " : mode === "reset" ? "Remember your password? " : "Already registered? "}
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => changeMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
        <p className="mt-4 text-center text-xs leading-5 text-muted-foreground">
          After registering and verifying your email, ask your organisation administrator to add your work email to the team.
        </p>
      </section>
    </main>
  );
}
