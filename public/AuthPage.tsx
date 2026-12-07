import { useState } from "react";
import { SignIn, SignUp } from "@clerk/react";

interface AuthPageProps {
  notice?: string;
  onRetry?: () => void;
}

export default function AuthPage({ notice, onRetry }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const isRegistering = mode === "register";

  return (
    <main className="auth-screen">
      <section className="auth-art" aria-label="Orbit student workspace overview">
        <div className="brand auth-brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>orbit<span className="brand-dot">.</span><small>STUDENT LIFE</small></span>
        </div>

        <div className="auth-art-copy">
          <span className="auth-overline">EVERY DEADLINE, ONE CALM VIEW</span>
          <h1>Stay ahead without the scramble.</h1>
          <p>Assignments, tasks, scholarships, and AI study guidance — organized in one calm student workspace.</p>
          <div className="auth-orbit" aria-hidden="true">
            <span>✦</span>
            <i />
            <b />
          </div>
        </div>

        <div className="auth-art-footer">Your academic life, clear and organized.</div>
      </section>

      <section className="auth-panel" aria-label={isRegistering ? "Create your account" : "Sign in to Orbit"}>
        <div className="auth-form-wrap auth-clerk-wrap">
          <div className="brand auth-mobile-brand">
            <span className="brand-mark" aria-hidden="true">S</span>
            <span>orbit<span className="brand-dot">.</span><small>STUDENT LIFE</small></span>
          </div>

          {notice && (
            <div className="auth-notice" role="status">
              <span>{notice}</span>
              {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
            </div>
          )}

          {isRegistering ? (
            <SignUp routing="hash" />
          ) : (
            <SignIn routing="hash" />
          )}

          <p className="auth-switch">
            {isRegistering ? "Already have an account?" : "New to Orbit?"}{" "}
            <button type="button" onClick={() => setMode(isRegistering ? "login" : "register")}>
              {isRegistering ? "Sign in" : "Create account"}
            </button>
          </p>

          <p className="auth-security">
            <span aria-hidden="true">✓</span>
            Secured with Clerk authentication. Your academic records remain private to your account.
          </p>
        </div>
      </section>
    </main>
  );
}
