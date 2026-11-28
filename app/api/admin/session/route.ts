import { clearAdminCookie, createAdminCookie, readBoundedJson, requireSameOrigin } from '../../../../lib/generation/auth';
import { errorResponse, ServiceError } from '../../../../lib/generation/errors';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const body = await readBoundedJson(request, 1000) as { token?: unknown };
    if (typeof body.token !== 'string' || body.token.length > 512) throw new ServiceError('invalid_token', 'Enter an administrator key.');
    const cookie = createAdminCookie(body.token, new URL(request.url).protocol === 'https:');
    return Response.json({ authenticated: true }, { headers: { 'Set-Cookie': cookie, 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    return Response.json({ authenticated: false }, { headers: { 'Set-Cookie': clearAdminCookie(new URL(request.url).protocol === 'https:'), 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
