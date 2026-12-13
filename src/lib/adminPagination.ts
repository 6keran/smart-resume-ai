export function adminPagination(params: URLSearchParams, defaultLimit: number) {
  const pageValue = params.get('page') ?? '1';
  const limitValue = params.get('limit') ?? String(defaultLimit);
  const page = Number(pageValue);
  const limit = Number(limitValue);
  const offset = (page - 1) * limit;
  if (!/^[1-9]\d*$/.test(pageValue) || !/^[1-9]\d*$/.test(limitValue) ||
      !Number.isSafeInteger(offset) || limit > 100 || offset > 100_000) {
    return Response.json({ message: 'Invalid page or limit. Choose up to 100 rows and an offset up to 100,000.' }, { status: 400 });
  }
  return { page, limit, offset };
}
