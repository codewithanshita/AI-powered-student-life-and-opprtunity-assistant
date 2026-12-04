import type { Request, Response } from "express";

export const AUTH_COOKIE_NAME = "student_session";
const productionCookie = process.env.NODE_ENV === "production";

export function readAuthCookie(req: Request): string | undefined {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return undefined;

  const entry = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_COOKIE_NAME}=`));
  if (!entry) return undefined;

  try {
    return decodeURIComponent(entry.slice(AUTH_COOKIE_NAME.length + 1));
  } catch {
    return undefined;
  }
}

export function setAuthCookie(res: Response, token: string): void {
  const attributes = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=86400",
  ];
  if (productionCookie) attributes.push("Secure");
  res.append("Set-Cookie", attributes.join("; "));
}

export function clearAuthCookie(res: Response): void {
  const attributes = [
    `${AUTH_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (productionCookie) attributes.push("Secure");
  res.append("Set-Cookie", attributes.join("; "));
}
