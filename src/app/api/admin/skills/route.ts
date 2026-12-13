import { readRequestObject } from '@/lib/requestLimits';
import { NextResponse } from 'next/server';
import {
  getSkillsCatalogWithMetrics,
  toggleSkillStatus,
  updateSkill,
} from '@/lib/db';
import { getAuthenticatedAdmin } from '@/server/auth/adminSession';

async function checkAdminAuth() {
  return Boolean(await getAuthenticatedAdmin());
}

export async function GET() {
  try {
    const isAuthed = await checkAdminAuth();
    if (!isAuthed) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const skills = await getSkillsCatalogWithMetrics();
    return NextResponse.json({ skills });
  } catch (err) {
    console.error('API /api/admin/skills GET error:', err);
    return NextResponse.json({ message: 'Failed to retrieve skills' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const isAuthed = await checkAdminAuth();
    if (!isAuthed) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const { id, is_active } = body;

    if (!id || typeof is_active !== 'boolean') {
      return NextResponse.json({ message: 'id and is_active are required.' }, { status: 400 });
    }

    const success = await toggleSkillStatus(id, is_active);
    if (!success) {
      return NextResponse.json({ message: 'Skill not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, is_active });
  } catch (err) {
    console.error('API /api/admin/skills PATCH error:', err);
    return NextResponse.json({ message: 'Failed to update skill status' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const isAuthed = await checkAdminAuth();
    if (!isAuthed) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await readRequestObject(req);
    if (body instanceof Response) return body;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Invalid or malformed JSON payload' }, { status: 400 });
    }
    const { id, name, category, description } = body;

    if (!id) {
      return NextResponse.json({ message: 'Skill ID is required.' }, { status: 400 });
    }

    const success = await updateSkill(id, { name, category, description });
    if (!success) {
      return NextResponse.json({ message: 'Skill not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('API /api/admin/skills PUT error:', err);
    return NextResponse.json({ message: 'Failed to update skill' }, { status: 500 });
  }
}
