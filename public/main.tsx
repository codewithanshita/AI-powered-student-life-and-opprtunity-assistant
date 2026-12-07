import React from "react";
import { createRoot } from "react-dom/client";
import { ClerkFailed, ClerkLoaded, ClerkLoading, ClerkProvider } from "@clerk/react";
import App from "./App";
import "./styles.css";

function validPublishableKey(value: string | undefined): string {
  const trimmed = value?.trim() || "";
  if (!trimmed || trimmed.includes("your_publishable_key_here")) return "";
  return trimmed;
}

const publishableKey =
  validPublishableKey(import.meta.env.CLERK_PUBLISHABLE_KEY) ||
  validPublishableKey(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Dashboard root element was not found.");

createRoot(rootElement).render(
  <React.StrictMode>
    {publishableKey ? (
      <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/">
        <ClerkLoading>
          <main className="auth-checking">
            <span className="brand-mark" aria-hidden="true">S</span>
            <span className="auth-spinner" aria-hidden="true" />
            Checking your sign-in…
          </main>
        </ClerkLoading>
        <ClerkFailed>
          <main className="auth-checking">
            <strong>Clerk failed to load.</strong>
            <span>Check CLERK_PUBLISHABLE_KEY / VITE_CLERK_PUBLISHABLE_KEY in .env and allow clerk.accounts.dev in your browser, then refresh.</span>
          </main>
        </ClerkFailed>
        <ClerkLoaded>
          <App />
        </ClerkLoaded>
      </ClerkProvider>
    ) : (
      <main className="auth-checking">
        <strong>Clerk is not configured.</strong>
        <span>Add CLERK_PUBLISHABLE_KEY or VITE_CLERK_PUBLISHABLE_KEY to your .env file and restart Vite.</span>
      </main>
    )}
  </React.StrictMode>,
);
