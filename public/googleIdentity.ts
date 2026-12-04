export interface GoogleCredentialResponse {
  credential?: string;
}

export interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
        ux_mode: "popup";
      }): void;
      renderButton(
        parent: HTMLElement,
        options: {
          type: "standard";
          theme: "outline";
          size: "large";
          text: "continue_with";
          shape: "rectangular";
          logo_alignment: "left";
          width: number;
        },
      ): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

let googleScriptLoad: Promise<GoogleIdentityServices> | undefined;

export function loadGoogleIdentityServices(): Promise<GoogleIdentityServices> {
  if (window.google?.accounts.id) return Promise.resolve(window.google);
  if (googleScriptLoad) return googleScriptLoad;

  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  script.defer = true;

  googleScriptLoad = new Promise<GoogleIdentityServices>((resolve, reject) => {
    script.addEventListener("load", () => {
      if (window.google?.accounts.id) resolve(window.google);
      else reject(new Error("Google Identity Services did not initialize."));
    }, { once: true });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error("Google Identity Services could not be loaded."));
    }, { once: true });
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    googleScriptLoad = undefined;
    throw error;
  });

  return googleScriptLoad;
}
