import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getUser, isEnrolled, isUuid } from "@/lib/lms/server";

// GET /api/lms/quizzes/:id — questions for an enrolled student. The answer key is never returned.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { data: quiz, error } = await supabase
    .from("lms_quizzes")
    .select("id, course_id, title, pass_percent")
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });
  if (!quiz) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(await isEnrolled(user.id, quiz.course_id))) {
    return NextResponse.json({ error: "Enrollment required" }, { status: 403 });
  }

  const { data: questions, error: qError } = await supabase
    .from("lms_questions")
    .select("id, type, prompt, options, points")
    .eq("quiz_id", id)
    .order("position", { ascending: true });
  if (qError) return NextResponse.json({ error: "DB error" }, { status: 500 });

  const { data: best } = await supabase
    .from("lms_attempts")
    .select("percent, passed")
    .eq("user_id", user.id)
    .eq("quiz_id", id)
    .order("percent", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({
    quiz: { id: quiz.id, title: quiz.title, pass_percent: quiz.pass_percent },
    questions: questions ?? [],
    best_attempt: best ?? null,
  });
}
