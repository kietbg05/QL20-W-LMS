// Shared helpers for /api/lms/* routes (server only).
import { supabase } from "@/lib/supabase";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

// Resolves the Supabase user from "Authorization: Bearer <access_token>", or null.
export async function getUser(req: Request) {
  if (!supabase) return null;
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data } = await supabase.auth.getUser(token);
  return data.user ?? null;
}

export async function isEnrolled(userId: string, courseId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data } = await supabase
    .from("lms_enrollments")
    .select("id")
    .eq("user_id", userId)
    .eq("course_id", courseId)
    .maybeSingle();
  return Boolean(data);
}
