"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { AuthModal } from "@/components/AuthModal";
import { Button } from "@/components/ui/button";
import { authHeaders, useAccessToken } from "@/lib/lms/use-session";

interface Course {
  id: string;
  title: string;
  description: string | null;
  level: string | null;
  enrolled: boolean;
}

export default function CoursesPage() {
  const { token, ready } = useAccessToken();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/lms/courses", { headers: authHeaders(token) });
      if (!res.ok) throw new Error();
      setCourses((await res.json()).courses);
      setError(null);
    } catch {
      setError("Không tải được danh sách khóa học. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function enroll(courseId: string) {
    if (!token) { setShowAuth(true); return; }
    setBusyId(courseId);
    setError(null);
    try {
      const res = await fetch(`/api/lms/courses/${courseId}/enroll`, { method: "POST", headers: authHeaders(token) });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      setError("Ghi danh không thành công. Vui lòng thử lại.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link href="/"><Logo /></Link>
          {ready && !token && <Button size="sm" onClick={() => setShowAuth(true)}>Đăng nhập / Đăng ký</Button>}
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">Khóa học</h1>
        <p className="mt-1 text-slate-600">Ghi danh, làm bài kiểm tra và hỏi trợ lý AI của khóa học.</p>

        {error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading && <p className="mt-6 text-slate-500">Đang tải...</p>}
        {!loading && !error && courses.length === 0 && <p className="mt-6 text-slate-500">Chưa có khóa học nào.</p>}

        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {courses.map((c) => (
            <li key={c.id} className="flex flex-col rounded-xl border bg-white p-5 shadow-sm">
              {c.level && <span className="mb-2 w-fit rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">{c.level}</span>}
              <h2 className="font-semibold text-slate-900">{c.title}</h2>
              <p className="mt-1 flex-1 text-sm text-slate-600">{c.description}</p>
              <div className="mt-4 flex gap-2">
                <Link href={`/courses/${c.id}`} className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-slate-50">Xem chi tiết</Link>
                {c.enrolled ? (
                  <span className="inline-flex h-9 items-center px-2 text-sm font-medium text-green-700">Đã ghi danh</span>
                ) : (
                  <Button size="sm" disabled={busyId === c.id} onClick={() => enroll(c.id)}>
                    {busyId === c.id ? "Đang ghi danh..." : "Ghi danh"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {showAuth && (
        <AuthModal
          initialTab="signup"
          redirectPath="/courses"
          onClose={() => setShowAuth(false)}
          onSuccess={() => setShowAuth(false)}
        />
      )}
    </main>
  );
}
