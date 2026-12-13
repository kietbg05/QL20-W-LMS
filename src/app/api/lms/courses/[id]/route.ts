import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getUser, isEnrolled, isUuid } from "@/lib/lms/server";

// GET /api/lms/courses/:id — course detail with its quizzes (no answer keys).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { data: course, error } = await supabase
    .from("lms_courses")
    .select("id, title, description, level")
    .eq("id", id)
    .eq("published", true)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data: quizzes, error: quizError } = await supabase
    .from("lms_quizzes")
    .select("id, title, pass_percent")
    .eq("course_id", id)
    .order("created_at", { ascending: true });
  if (quizError) return NextResponse.json({ error: "DB error" }, { status: 500 });

  const user = await getUser(req);
  const enrolled = user ? await isEnrolled(user.id, id) : false;

  return NextResponse.json({ course, quizzes: quizzes ?? [], enrolled });
}
