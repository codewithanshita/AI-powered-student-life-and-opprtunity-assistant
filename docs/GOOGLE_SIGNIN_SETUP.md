# Google Sign-In setup

Google account sign-in uses Google Identity Services and a dedicated OAuth web client. The browser sends Google's ID token to the application, and the backend verifies it before creating an Orbit session. The existing Gmail read-only integration remains a separate OAuth flow and is not used for login.

## 1. Create a Google Cloud project

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project for Orbit or select an existing project.
3. Keep the project selected for the remaining setup.

## 2. Configure the OAuth consent screen

1. Open **Google Auth Platform** (or **APIs & Services → OAuth consent screen**).
2. Choose **External** for a typical student-facing app, or the appropriate audience for your organization.
3. Enter the application name, support email, and developer contact email.
4. Add the basic profile scopes used for sign-in: `openid`, `email`, and `profile`.
5. While the app is in testing, add the Google accounts that should be allowed to sign in as test users.

Google may require additional verification before an externally available production app can be used broadly.

## 3. Create a dedicated Web application OAuth client

1. In **Google Auth Platform → Clients** (or **APIs & Services → Credentials**), create an **OAuth client ID**.
2. Choose **Web application**.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173`
   - `http://127.0.0.1:5173` (the current development server also uses this origin)
4. Save the client and copy its client ID.
5. Do not create or configure a client secret for the frontend. The Google client ID is public; the backend validates tokens against it.

This client is for account sign-in. Do not reuse Gmail OAuth tokens or Gmail callback URLs for identity authentication. The existing Gmail integration's `GOOGLE_CLIENT_ID` setting is intentionally separate.

## 4. Configure local environment

In the project-root `.env` file, set both variables to the dedicated client ID you just created:

```dotenv
GOOGLE_SIGNIN_CLIENT_ID=your-dedicated-web-client-id.apps.googleusercontent.com
VITE_GOOGLE_CLIENT_ID=your-dedicated-web-client-id.apps.googleusercontent.com
```

`GOOGLE_SIGNIN_CLIENT_ID` is read only by the backend token verifier. `VITE_GOOGLE_CLIENT_ID` is included in the frontend build so Google Identity Services can display its official sign-in button. Do not put private keys, client secrets, or server secrets in a `VITE_` variable. The existing Gmail OAuth variables are not changed by this setup.

## 5. Restart the development server

Stop and restart the app so both the frontend and backend load the new values:

```powershell
npm run dev
```

The frontend is served on `http://127.0.0.1:5173` by default. If you open it at `http://localhost:5173`, that origin is also authorized above.

## 6. Test Google Sign-In

1. Open the login page and choose **Continue with Google**.
2. Select an account authorized for the OAuth consent screen.
3. After successful verification, Orbit should create its normal HttpOnly session cookie and open the dashboard.
4. Try the same Google account again; it should sign in to the same account rather than create a duplicate.
5. For a test account without an existing Orbit user, a new account should be created from the verified Google profile.

The app never accepts a frontend-supplied email or name as proof of identity. The backend verifies the ID token's signature, issuer, audience, expiry, subject, and verified email before issuing an Orbit session.

## Production setup

Before deployment, add the exact production HTTPS site origin (for example, `https://app.example.com`) to the OAuth client's **Authorized JavaScript origins** and configure the same dedicated client ID in the production frontend build and backend environment. Set `VITE_GOOGLE_CLIENT_ID` at build time, set `GOOGLE_SIGNIN_CLIENT_ID` in the server runtime, and rebuild/redeploy the frontend after changing its value. Never add a client secret to frontend configuration. Complete any Google consent-screen verification/publishing requirements that apply to your users.
