import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getUser, isUuid } from "@/lib/lms/server";

// POST /api/lms/courses/:id/enroll — idempotent enrollment for the signed-in user.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { data: course, error: courseError } = await supabase
    .from("lms_courses")
    .select("id")
    .eq("id", id)
    .eq("published", true)
    .maybeSingle();
  if (courseError) return NextResponse.json({ error: "DB error" }, { status: 500 });
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { error } = await supabase
    .from("lms_enrollments")
    .upsert({ user_id: user.id, course_id: id }, { onConflict: "user_id,course_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });

  return NextResponse.json({ enrolled: true });
}

// DELETE /api/lms/courses/:id/enroll — leave the course.
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { error } = await supabase
    .from("lms_enrollments")
    .delete()
    .eq("user_id", user.id)
    .eq("course_id", id);
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });

  return NextResponse.json({ enrolled: false });
}
