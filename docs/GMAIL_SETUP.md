# Gmail read-only integration setup

Gmail OAuth is separate from Google account sign-in. Gmail credentials and tokens must remain backend-only.

## Google Cloud setup

1. Select the Google Cloud project for Orbit and enable the Gmail API.
2. Configure the OAuth consent screen and add test users while the app is in testing.
3. Create a **Web application** OAuth client.
4. Add this exact local authorized redirect URI:

   ```text
   http://127.0.0.1:5000/api/integrations/gmail/callback
   ```

5. Grant the Gmail read-only scope requested by the app:

   ```text
   https://www.googleapis.com/auth/gmail.readonly
   ```

Google may require consent-screen verification before external users can authorize access.

## Local configuration

Set these variables in the root `.env` file using values from your own Google Cloud project:

```dotenv
GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-web-client-secret
GOOGLE_REDIRECT_URI=http://127.0.0.1:5000/api/integrations/gmail/callback
FRONTEND_URL=http://127.0.0.1:5173
```

Do not expose the client secret or OAuth tokens in frontend variables, source files, logs, or commits. The redirect URI in `.env` must exactly match the URI registered with Google. Restart the backend after updating the environment, then connect Gmail from **Connections** in Orbit.

The browser is redirected back to Orbit after consent. Gmail status is scoped to the signed-in user, and the API returns message metadata rather than message bodies or attachments.

## Current limitation

The current Gmail OAuth state and token store is process-memory only. Connections are lost when the backend restarts and are not appropriate for persistent or production use. Production deployment requires a durable, access-controlled credential store with encryption at rest and a token lifecycle/revocation policy. No real Gmail API call is tested by the local automated suite.
