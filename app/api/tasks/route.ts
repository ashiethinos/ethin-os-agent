import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getTasks, updateTaskStatus, type TaskStatus } from '@/lib/tasks';

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session.userEmail) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = (searchParams.get('status') ?? undefined) as TaskStatus | undefined;
    const limitRaw = searchParams.get('limit');
    const limit = limitRaw ? Number(limitRaw) : undefined;

    const result = await getTasks({ ownerEmail: session.userEmail, status, limit });
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session.userEmail) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const body = await req.json();
    const { taskId, status } = body as { taskId?: string; status?: TaskStatus };
    if (!taskId || !status) {
      return NextResponse.json({ error: 'taskId and status are required' }, { status: 400 });
    }

    const result = await updateTaskStatus({ ownerEmail: session.userEmail, taskId, status });
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

