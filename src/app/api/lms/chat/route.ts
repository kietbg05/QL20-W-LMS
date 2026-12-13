import { NextResponse } from "next/server";
import { ratelimit } from "@/lib/ratelimit";
import { supabase } from "@/lib/supabase";
import { generateTutorReply, hasGeminiApiKey, TutorGeminiError } from "@/lib/learn/gemini";
import { getUser, isEnrolled, isUuid } from "@/lib/lms/server";
import { buildCoursePrompt, sanitizeChatText, sanitizeHistory } from "@/lib/lms/chat-prompt";

// POST /api/lms/chat  { course_id, message, history?: [{role, content}] }
// Course-scoped chatbot for enrolled students. Stateless: the client sends recent history.
export async function POST(req: Request) {
  if (!supabase) return NextResponse.json({ error: "Service unavailable" }, { status: 503 });

  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!hasGeminiApiKey()) return NextResponse.json({ error: "Chatbot unavailable" }, { status: 503 });

  if (ratelimit) {
    const { success, limit, remaining, reset } = await ratelimit.limit(`lms:${user.id}`);
    if (!success) return NextResponse.json({ error: "rate_limit", limit, remaining, reset }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const message = sanitizeChatText(body.message);
  if (!message) return NextResponse.json({ error: "Invalid message" }, { status: 400 });

  const history = sanitizeHistory(body.history);
  if (!history) return NextResponse.json({ error: "Invalid history" }, { status: 400 });

  if (!isUuid(body.course_id)) return NextResponse.json({ error: "Invalid course_id" }, { status: 400 });
  const courseId = body.course_id;

  if (!(await isEnrolled(user.id, courseId))) {
    return NextResponse.json({ error: "Enrollment required" }, { status: 403 });
  }

  const { data: course, error } = await supabase
    .from("lms_courses")
    .select("title, description, level")
    .eq("id", courseId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "DB error" }, { status: 500 });
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const { reply } = await generateTutorReply({
      prompt: buildCoursePrompt({
        courseTitle: course.title,
        courseDescription: course.description,
        level: course.level,
        history,
        message,
      }),
    });
    return NextResponse.json({ reply });
  } catch (err) {
    const status = err instanceof TutorGeminiError && err.code === "timeout" ? 504 : 502;
    return NextResponse.json({ error: "Chatbot unavailable" }, { status });
  }
}
