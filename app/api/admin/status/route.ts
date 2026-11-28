import { isAdministrator } from '../../../../lib/generation/auth';
import { configurationStatus } from '../../../../lib/generation/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return Response.json({ ...configurationStatus(), authenticated: isAdministrator(request) }, { headers: { 'Cache-Control': 'no-store' } });
}
