import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { changeCompetition, competitionLock } from "@/lib/competition-server";
export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const { action, payload = {} } = await request.json();
    await db.$transaction(async tx => { await competitionLock(tx); await changeCompetition(tx, action, payload); }, { timeout: 30000 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update cycles.";
    return NextResponse.json({ error: message }, { status: message === "Admin authorization required" ? 401 : 400 });
  }
}
