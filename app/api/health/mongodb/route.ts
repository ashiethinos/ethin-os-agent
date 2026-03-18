import { NextResponse } from 'next/server';
import { getDb } from '@/lib/mongodb';

export async function GET() {
  try {
    const db = await getDb();
    // cheap no-op command to validate auth/connection
    await db.command({ ping: 1 });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message ?? 'MongoDB connection failed',
      },
      { status: 500 }
    );
  }
}

