export function GET() {
  return Response.json({message:'Internal certificate verification has been retired.'},
    {status:410, headers:{'Cache-Control':'no-store'}});
}
