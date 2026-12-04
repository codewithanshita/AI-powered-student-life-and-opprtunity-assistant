import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { studentApi } from "./studentApi";
import type { StudentProfile } from "./types";
import { loadGoogleIdentityServices } from "./googleIdentity";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || "";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.38 3.61v2.95h3.85c2.25-2.07 3.58-5.12 3.58-8.59Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.92l-3.85-2.95c-1.07.72-2.44 1.15-4.1 1.15-3.15 0-5.82-2.13-6.77-5H1.25v3.05A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.23 14.28a7.2 7.2 0 0 1 0-4.56V6.67H1.25a12 12 0 0 0 0 10.66l3.98-3.05Z" />
      <path fill="#EA4335" d="M12 4.77c1.77 0 3.36.61 4.61 1.81l3.45-3.45C17.95 1.16 15.24 0 12 0A12 12 0 0 0 1.25 6.67l3.98 3.05c.95-2.87 3.62-4.95 6.77-4.95Z" />
    </svg>
  );
}

interface AuthPageProps {
  onAuthenticated: (user: StudentProfile) => void;
  notice?: string;
  onRetry?: () => void;
}

export default function AuthPage({ onAuthenticated, notice, onRetry }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisibility, setPasswordVisibility] = useState(false);
  const [error, setError] = useState("");
  const [googleSignInNotice, setGoogleSignInNotice] = useState("");
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const [googleScriptFailed, setGoogleScriptFailed] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement>(null);

  const isRegistering = mode === "register";

  const completeGoogleSignIn = useCallback(async (credential: string) => {
    setGoogleSignInNotice("");
    setError("");
    setGoogleLoading(true);
    try {
      const result = await studentApi.loginWithGoogle(credential);
      onAuthenticated(result.user);
    } catch (requestError) {
      setGoogleSignInNotice(requestError instanceof Error
        ? requestError.message
        : "Google sign-in could not be completed. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  }, [onAuthenticated]);
  const googleCredentialHandler = useRef(completeGoogleSignIn);
  googleCredentialHandler.current = completeGoogleSignIn;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    let active = true;
    let resizeObserver: ResizeObserver | undefined;
    const renderGoogleButton = () => {
      const container = googleButtonRef.current;
      if (!active || !container) return;
      const width = Math.floor(container.getBoundingClientRect().width);
      if (width < 1) return;

      container.replaceChildren();
      window.google?.accounts.id.renderButton(container, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
        width,
      });
      setGoogleButtonReady(true);
    };

    loadGoogleIdentityServices().then((google) => {
      if (!active) return;
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        ux_mode: "popup",
        callback: (response) => {
          if (!response.credential) {
            setGoogleSignInNotice("Google sign-in did not complete. Please try again.");
            return;
          }
          void googleCredentialHandler.current(response.credential);
        },
      });
      renderGoogleButton();
      if (typeof ResizeObserver !== "undefined" && googleButtonRef.current) {
        resizeObserver = new ResizeObserver(renderGoogleButton);
        resizeObserver.observe(googleButtonRef.current.parentElement || googleButtonRef.current);
      } else {
        window.addEventListener("resize", renderGoogleButton);
      }
    }).catch(() => {
      if (active) setGoogleScriptFailed(true);
    });

    return () => {
      active = false;
      resizeObserver?.disconnect();
      window.removeEventListener("resize", renderGoogleButton);
    };
  }, []);

  function handleGoogleFallbackClick() {
    setGoogleSignInNotice(GOOGLE_CLIENT_ID
      ? "Google sign-in could not be loaded. Check your connection and try again."
      : "Google sign-in needs VITE_GOOGLE_CLIENT_ID and GOOGLE_SIGNIN_CLIENT_ID configuration.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setGoogleSignInNotice("");

    const normalizedEmail = email.trim().toLowerCase();
    if (isRegistering && !name.trim()) {
      setError("Enter your name to create an account.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password to continue.");
      return;
    }
    if (isRegistering && password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (isRegistering && password.length < 8) {
      setError("Choose a password with at least 8 characters.");
      return;
    }
    if (isRegistering && new TextEncoder().encode(password).length > 72) {
      setError("Choose a password no longer than 72 bytes.");
      return;
    }

    setLoading(true);
    try {
      const result = isRegistering
        ? await studentApi.register({ name: name.trim(), email: normalizedEmail, password })
        : await studentApi.login({ email: normalizedEmail, password });
      setPassword("");
      setConfirmPassword("");
      onAuthenticated(result.user);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "We could not sign you in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-art" aria-label="Welcome to Orbit">
        <a className="brand auth-brand" href="#login" aria-label="Orbit student life">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>orbit<span className="brand-dot">.</span><small>STUDENT LIFE</small></span>
        </a>
        <div className="auth-art-copy">
          <span className="auth-overline">YOUR NEXT CHAPTER STARTS HERE</span>
          <h1>Make space for<br />what matters.</h1>
          <p>Bring classes, opportunities and your goals into one calmer place.</p>
          <div className="auth-orbit" aria-hidden="true"><span>✦</span><i /><b /></div>
        </div>
        <span className="auth-art-footer">A little more focus. A lot more possibility.</span>
      </section>

      <section className="auth-panel" id="login">
        <div className="auth-mobile-brand">
          <span className="brand-mark" aria-hidden="true">S</span><strong>orbit<span className="brand-dot">.</span></strong>
        </div>
        <div className="auth-form-wrap">
          <span className="auth-kicker">{isRegistering ? "GET STARTED" : "WELCOME BACK"}</span>
          <h2>{isRegistering ? "Create your account" : "Sign in to your space"}</h2>
          <p className="auth-description">{isRegistering ? "Build a student dashboard that’s yours." : "Your student life, right where you left it."}</p>

          {notice && (
            <div className="auth-notice" role="status">
              <span>{notice}</span>
              {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
            </div>
          )}
          {error && <div className="auth-error" role="alert">{error}</div>}

          <form className="auth-form" onSubmit={submit} noValidate>
            {isRegistering && (
              <label className="auth-field">
                <span>Full name</span>
                <input autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Alex Morgan" required />
              </label>
            )}
            <label className="auth-field">
              <span>Email address</span>
              <input autoComplete="email" type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@university.edu" required />
            </label>
            <label className="auth-field">
              <span>Password</span>
              <span className="auth-password-wrap">
                <input
                  autoComplete={isRegistering ? "new-password" : "current-password"}
                  type={passwordVisibility ? "text" : "password"}
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={isRegistering ? "At least 8 characters" : "Enter your password"}
                  required
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setPasswordVisibility(!passwordVisibility)}
                  aria-label={passwordVisibility ? "Hide password" : "Show password"}
                  aria-pressed={passwordVisibility}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {passwordVisibility ? (
                      <>
                        <path d="m3 3 18 18" />
                        <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                        <path d="M9.9 5.1A11 11 0 0 1 12 5c6.4 0 10 7 10 7a15 15 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10 10 0 0 0 4-.8" />
                      </>
                    ) : (
                      <>
                        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </>
                    )}
                  </svg>
                </button>
              </span>
            </label>
            {isRegistering && (
              <label className="auth-field">
                <span>Confirm password</span>
                <input autoComplete="new-password" type="password" maxLength={72} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter it one more time" required />
              </label>
            )}
            <button className="auth-submit" type="submit" disabled={loading}>
              {loading ? <><span className="auth-spinner" aria-hidden="true" />{isRegistering ? "Creating account…" : "Signing in…"}</> : isRegistering ? "Create account" : "Sign in"}
              {!loading && <span aria-hidden="true">→</span>}
            </button>
            <div className="auth-divider" aria-hidden="true"><span>OR</span></div>
            <div className="auth-google-option" aria-busy={googleLoading}>
              {GOOGLE_CLIENT_ID && !googleScriptFailed ? (
                <>
                  {!googleButtonReady && (
                    <button className="auth-google-button auth-google-loading" type="button" disabled>
                      Loading Google Sign-In…
                    </button>
                  )}
                  <div
                    className="auth-google-widget"
                    ref={googleButtonRef}
                    hidden={!googleButtonReady}
                  />
                </>
              ) : (
                <button
                  type="button"
                  className="auth-google-button"
                  onClick={handleGoogleFallbackClick}
                  disabled={loading || googleLoading}
                >
                  <GoogleMark />
                  <span>Continue with Google</span>
                </button>
              )}
              {googleLoading && <p className="auth-google-status" role="status">Signing in with Google…</p>}
              {googleSignInNotice && <p className="auth-config-warning" role="status">{googleSignInNotice}</p>}
            </div>
          </form>

          <p className="auth-switch">
            {isRegistering ? "Already have an account?" : "New to Orbit?"}{" "}
            <button type="button" onClick={() => { setMode(isRegistering ? "login" : "register"); setError(""); setGoogleSignInNotice(""); }}>
              {isRegistering ? "Sign in" : "Create an account"}
            </button>
          </p>
          <p className="auth-security"><span aria-hidden="true">▣</span> Your password is protected and never shared with the browser session.</p>
        </div>
      </section>
    </main>
  );
}
