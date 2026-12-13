import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getUser } from "@/lib/lms/server";

// GET /api/lms/courses — published courses; `enrolled` is set when a valid token is sent.
export async function GET(req: Request) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const { data: courses, error } = await supabase
    .from("lms_courses")
    .select("id, title, description, level, created_at")
    .eq("published", true)
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });

  const user = await getUser(req);
  let enrolledIds = new Set<string>();
  if (user) {
    const { data: rows, error: enrollError } = await supabase
      .from("lms_enrollments")
      .select("course_id")
      .eq("user_id", user.id);
    if (enrollError) return NextResponse.json({ error: "DB error" }, { status: 500 });
    enrolledIds = new Set((rows ?? []).map((r) => r.course_id as string));
  }

  return NextResponse.json({
    courses: (courses ?? []).map((c) => ({ ...c, enrolled: enrolledIds.has(c.id) })),
  });
}
