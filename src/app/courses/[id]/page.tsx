"use client";

import Link from "next/link";
import { FormEvent, type ReactNode, use, useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Logo";
import { AuthModal } from "@/components/AuthModal";
import { Button } from "@/components/ui/button";
import { authHeaders, useAccessToken } from "@/lib/lms/use-session";

interface Course { id: string; title: string; description: string | null; level: string | null }
interface QuizSummary { id: string; title: string; pass_percent: number }
interface Question { id: string; type: "single" | "multiple" | "true_false" | "short_text"; prompt: string; options: string[] | null; points: number }
interface QuizData { quiz: QuizSummary; questions: Question[]; best_attempt: { percent: number; passed: boolean } | null }
interface QuizResult { score: number; maxScore: number; percent: number; passed: boolean; results: { questionId: string; correct: boolean; explanation: string | null }[] }
type Answer = number | number[] | string;
interface ChatMsg { role: "user" | "assistant"; content: string }

export default function CourseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { token, ready } = useAccessToken();
  const [course, setCourse] = useState<Course | null>(null);
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [enrolled, setEnrolled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/lms/courses/${id}`, { headers: authHeaders(token) });
      if (res.status === 404 || res.status === 400) { setError("Không tìm thấy khóa học."); return; }
      if (!res.ok) throw new Error();
      const data = await res.json();
      setCourse(data.course);
      setQuizzes(data.quizzes);
      setEnrolled(data.enrolled);
      setError(null);
    } catch {
      setError("Không tải được khóa học. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => { if (ready) load(); }, [ready, load]);

  async function enroll() {
    if (!token) { setShowAuth(true); return; }
    setEnrolling(true);
    try {
      const res = await fetch(`/api/lms/courses/${id}/enroll`, { method: "POST", headers: authHeaders(token) });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      setError("Ghi danh không thành công. Vui lòng thử lại.");
    } finally {
      setEnrolling(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link href="/"><Logo /></Link>
          <Link href="/courses" className="text-sm text-slate-600 hover:underline">← Tất cả khóa học</Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        {loading && <p className="text-slate-500">Đang tải...</p>}
        {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {course && (
          <>
            <section className="rounded-xl border bg-white p-6 shadow-sm">
              {course.level && <span className="mb-2 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">{course.level}</span>}
              <h1 className="text-2xl font-bold text-slate-900">{course.title}</h1>
              <p className="mt-2 text-slate-600">{course.description}</p>
              <div className="mt-4">
                {enrolled ? (
                  <span className="text-sm font-medium text-green-700">Bạn đã ghi danh khóa học này</span>
                ) : (
                  <Button onClick={enroll} disabled={enrolling}>{enrolling ? "Đang ghi danh..." : token ? "Ghi danh" : "Đăng nhập để ghi danh"}</Button>
                )}
              </div>
            </section>

            {enrolled && token && (
              <>
                {quizzes.map((q) => <QuizPanel key={q.id} quiz={q} token={token} />)}
                <ChatPanel courseId={course.id} token={token} />
              </>
            )}
            {!enrolled && <p className="text-sm text-slate-500">Ghi danh để làm bài kiểm tra và dùng trợ lý AI.</p>}
          </>
        )}
      </div>

      {showAuth && (
        <AuthModal initialTab="signup" redirectPath={`/courses/${id}`} onClose={() => setShowAuth(false)} onSuccess={() => setShowAuth(false)} />
      )}
    </main>
  );
}

function QuizPanel({ quiz, token }: { quiz: QuizSummary; token: string }) {
  const [data, setData] = useState<QuizData | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lms/quizzes/${quiz.id}`, { headers: authHeaders(token) });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setAnswers({});
      setResult(null);
    } catch {
      setError("Không tải được bài kiểm tra.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lms/quizzes/${quiz.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ answers }),
      });
      if (!res.ok) throw new Error();
      setResult(await res.json());
    } catch {
      setError("Nộp bài không thành công. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  function toggle(qid: string, index: number) {
    setAnswers((cur) => {
      const prev = Array.isArray(cur[qid]) ? (cur[qid] as number[]) : [];
      return { ...cur, [qid]: prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index] };
    });
  }

  return (
    <section className="rounded-xl border bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-slate-900">{quiz.title}</h2>
          <p className="text-sm text-slate-500">Điểm đạt: {quiz.pass_percent}%</p>
        </div>
        {!data && <Button size="sm" onClick={start} disabled={busy}>{busy ? "Đang tải..." : "Làm bài"}</Button>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

      {data && (
        <div className="mt-4 space-y-5">
          {data.best_attempt && <p className="text-sm text-slate-500">Điểm cao nhất trước đó: {data.best_attempt.percent}%</p>}
          {data.questions.map((q, n) => {
            const r = result?.results.find((x) => x.questionId === q.id);
            return (
              <fieldset key={q.id} className="space-y-2" disabled={Boolean(result)}>
                <legend className="font-medium text-slate-800">{n + 1}. {q.prompt}</legend>
                {q.type === "short_text" ? (
                  <input
                    className="w-full rounded-md border px-3 py-2 text-sm"
                    maxLength={500}
                    value={typeof answers[q.id] === "string" ? (answers[q.id] as string) : ""}
                    onChange={(e) => setAnswers((cur) => ({ ...cur, [q.id]: e.target.value }))}
                  />
                ) : (
                  (q.options ?? []).map((opt, i) => (
                    <label key={i} className="flex items-center gap-2 text-sm">
                      <input
                        type={q.type === "multiple" ? "checkbox" : "radio"}
                        name={q.id}
                        checked={q.type === "multiple" ? ((answers[q.id] as number[] | undefined) ?? []).includes(i) : answers[q.id] === i}
                        onChange={() => (q.type === "multiple" ? toggle(q.id, i) : setAnswers((cur) => ({ ...cur, [q.id]: i })))}
                      />
                      {opt}
                    </label>
                  ))
                )}
                {r && (
                  <p className={`text-sm ${r.correct ? "text-green-700" : "text-red-700"}`}>
                    {r.correct ? "Đúng" : "Chưa đúng"}{r.explanation ? ` — ${r.explanation}` : ""}
                  </p>
                )}
              </fieldset>
            );
          })}
          {result ? (
            <div className="rounded-md bg-slate-50 p-4">
              <p className="font-semibold">{result.score}/{result.maxScore} điểm ({result.percent}%) — {result.passed ? "Đạt" : "Chưa đạt"}</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={start} disabled={busy}>Làm lại</Button>
            </div>
          ) : (
            <Button onClick={submit} disabled={busy}>{busy ? "Đang nộp..." : "Nộp bài"}</Button>
          )}
        </div>
      )}
    </section>
  );
}

// Render **bold** spans from AI replies as <strong>, without HTML injection.
// Paired markers become bold; any leftover unpaired "**" is dropped.
function renderBold(text: string): ReactNode[] {
  return text.split(/\*\*([\s\S]+?)\*\*/).map((part, i) =>
    i % 2 === 1
      ? <strong key={i} className="font-semibold">{part}</strong>
      : part.replaceAll("**", "")
  );
}

function ChatPanel({ courseId, token }: { courseId: string; token: string }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sending]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    setInput("");
    const history = messages.slice(-10);
    setMessages((cur) => [...cur, { role: "user", content: message }]);
    try {
      const res = await fetch("/api/lms/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ course_id: courseId, message, history }),
      });
      if (res.status === 429) throw new Error("Bạn hỏi hơi nhiều, vui lòng thử lại sau.");
      if (!res.ok) throw new Error("Trợ lý AI đang bận. Vui lòng thử lại.");
      const data = await res.json();
      setMessages((cur) => [...cur, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Có lỗi xảy ra.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-xl border bg-white p-6 shadow-sm">
      <h2 className="font-semibold text-slate-900">Trợ lý AI của khóa học</h2>
      <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
        {messages.length === 0 && <p className="text-sm text-slate-500">Hỏi bất cứ điều gì về nội dung khóa học.</p>}
        {messages.map((m, i) => (
          <div key={i} className={`whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${m.role === "user" ? "ml-8 bg-indigo-50 text-slate-900" : "mr-8 bg-slate-100 text-slate-800"}`}>
            {m.role === "assistant" ? renderBold(m.content) : m.content}
          </div>
        ))}
        {sending && <p className="text-sm text-slate-500">Đang trả lời...</p>}
        <div ref={endRef} />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          className="flex-1 rounded-md border px-3 py-2 text-sm"
          placeholder="Nhập câu hỏi..."
          maxLength={2000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <Button type="submit" size="sm" disabled={sending || !input.trim()}>Gửi</Button>
      </form>
    </section>
  );
}
