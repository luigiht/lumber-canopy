import { BUILD_ID } from '@/lib/updateCheck';

export const dynamic = 'force-dynamic';

/** The deployed build's ID, so open pages notice a newer deploy and ask for a reload. */
export function GET(): Response {
  return Response.json({ buildId: BUILD_ID }, { headers: { 'cache-control': 'no-store' } });
}
