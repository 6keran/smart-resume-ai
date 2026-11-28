import { getUserFromRequest } from '@/lib/userSession';
import { getDb } from '@/server/db';
export async function GET(req:Request) {
  const user=await getUserFromRequest(req);
  if(!user) return Response.json({message:'Unauthorized'},{status:401});
  if(new URL(req.url).searchParams.has('code')) return Response.json({message:'Verification retired.'},{status:410});
  const certificates=await getDb().prepare('SELECT * FROM user_external_credentials WHERE user_id=? AND withdrawn_at IS NULL ORDER BY completed_on DESC').all(user.id);
  return Response.json({certificates},{headers:{'Cache-Control':'private, no-store'}});
}
