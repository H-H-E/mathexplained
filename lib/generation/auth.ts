import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ServiceError } from './errors';

const COOKIE_NAME = 'math_admin';
const SESSION_SECONDS = 4 * 60 * 60;

function safeEquals(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest();
  const right = createHash('sha256').update(b).digest();
  return timingSafeEqual(left, right);
}

function configuredToken(): string {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 32) throw new ServiceError('admin_not_configured', 'Administrator access is not configured.', 503);
  return token;
}

function sign(value: string, token: string): string {
  return createHmac('sha256', token).update(`math-explained-admin:${value}`).digest('base64url');
}

function validCookie(request: Request, token: string): boolean {
  const cookie = request.headers.get('cookie')?.split(';').map(value => value.trim()).find(value => value.startsWith(`${COOKIE_NAME}=`));
  const [expiration, signature] = (cookie?.slice(COOKIE_NAME.length + 1) ?? '').split('.');
  if (!expiration || !signature || !/^\d+$/.test(expiration)) return false;
  const expires = Number(expiration);
  if (expires < Date.now() || expires > Date.now() + SESSION_SECONDS * 1000 + 1000) return false;
  return safeEquals(signature, sign(expiration, token));
}

export function isAdministrator(request: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 32) return false;
  const authorization = request.headers.get('authorization');
  if (authorization?.startsWith('Bearer ') && safeEquals(authorization.slice(7), token)) return true;
  return validCookie(request, token);
}

export function requireAdministrator(request: Request, mutation = false): void {
  configuredToken();
  if (!isAdministrator(request)) throw new ServiceError('unauthorized', 'Sign in as an administrator to run paid generation or publish a lesson.', 401);
  if (mutation && !request.headers.get('authorization')?.startsWith('Bearer ')) requireSameOrigin(request);
}

export function requireSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    throw new ServiceError('origin_rejected', 'This action must be submitted from the Math Explained site.', 403);
  }
}

export function createAdminCookie(candidate: string, secure = true): string {
  const token = configuredToken();
  if (!safeEquals(candidate, token)) throw new ServiceError('unauthorized', 'The administrator key was not accepted.', 401);
  const expiration = String(Date.now() + SESSION_SECONDS * 1000);
  return `${COOKIE_NAME}=${expiration}.${sign(expiration, token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure ? '; Secure' : ''}`;
}

export function clearAdminCookie(secure = true): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

export async function readBoundedJson(request: Request, maximumBytes = 12_000): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maximumBytes) throw new ServiceError('request_too_large', 'The request is too large.', 413);
  if (!request.headers.get('content-type')?.includes('application/json')) throw new ServiceError('json_required', 'Send the request as JSON.', 415);
  const reader = request.body?.getReader();
  if (!reader) throw new ServiceError('invalid_json', 'The request body is empty.');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maximumBytes) { await reader.cancel(); throw new ServiceError('request_too_large', 'The request is too large.', 413); }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new ServiceError('invalid_json', 'The request does not contain valid JSON.'); }
}
