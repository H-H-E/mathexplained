import { requireAdministrator } from '../../../../../lib/generation/auth';
import { errorResponse, ServiceError } from '../../../../../lib/generation/errors';
import { readJob, loadArtifact } from '../../../../../lib/generation/jobs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireAdministrator(request);
    const job = await readJob((await context.params).id);
    if (!job?.artifacts.preview) throw new ServiceError('preview_pending', 'The rendered preview is not ready yet.', 404);
    const artifact = await loadArtifact<{ html: string }>(job.artifacts.preview);
    if (!artifact) throw new ServiceError('preview_missing', 'The saved preview could not be found.', 404);
    return new Response(artifact.html, { headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
    } });
  } catch (error) { return errorResponse(error); }
}
