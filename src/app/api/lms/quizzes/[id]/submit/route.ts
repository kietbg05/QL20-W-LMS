import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { getUser, isEnrolled, isUuid } from "@/lib/lms/server";
import { gradeQuiz, parseAnswers, type QuizQuestion } from "@/lib/lms/grading";

// POST /api/lms/quizzes/:id/submit  { answers: { [questionId]: number | number[] | string } }
// Grades on the server, stores the attempt, returns per-question correctness.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const rawAnswers = (body as { answers?: unknown } | null)?.answers;

  const { data: quiz, error } = await supabase
    .from("lms_quizzes")
    .select("id, course_id, pass_percent")
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });
  if (!quiz) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!(await isEnrolled(user.id, quiz.course_id))) {
    return NextResponse.json({ error: "Enrollment required" }, { status: 403 });
  }

  const { data: rows, error: qError } = await supabase
    .from("lms_questions")
    .select("id, type, prompt, options, correct, points, explanation")
    .eq("quiz_id", id)
    .order("position", { ascending: true });
  if (qError) return NextResponse.json({ error: "DB error" }, { status: 500 });

  const questions = (rows ?? []) as QuizQuestion[];
  if (questions.length === 0) return NextResponse.json({ error: "Quiz has no questions" }, { status: 409 });

  const answers = parseAnswers(rawAnswers, questions);
  if (!answers) return NextResponse.json({ error: "Invalid answers" }, { status: 400 });

  const result = gradeQuiz(questions, answers, quiz.pass_percent);

  const { error: insertError } = await supabase.from("lms_attempts").insert({
    user_id: user.id,
    quiz_id: id,
    answers,
    score: result.score,
    max_score: result.maxScore,
    percent: result.percent,
    passed: result.passed,
  });
  if (insertError) return NextResponse.json({ error: "DB error" }, { status: 500 });

  return NextResponse.json(result);
}
