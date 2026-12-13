-- LMS module (MAN104) — courses, enrollments, quizzes, attempts
-- Run this in: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Do NOT run supabase db push in production.

CREATE TABLE IF NOT EXISTS lms_courses (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT        NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT,
  level       TEXT,
  published   BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE lms_courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lms_courses: select published"
  ON lms_courses FOR SELECT USING (published);

CREATE TABLE IF NOT EXISTS lms_enrollments (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id   UUID        NOT NULL REFERENCES lms_courses(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, course_id)
);

ALTER TABLE lms_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lms_enrollments: select own"
  ON lms_enrollments FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "lms_enrollments: insert own"
  ON lms_enrollments FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM lms_courses c WHERE c.id = course_id AND c.published)
  );

CREATE POLICY "lms_enrollments: delete own"
  ON lms_enrollments FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_lms_enrollments_user_id ON lms_enrollments(user_id);
CREATE INDEX idx_lms_enrollments_course_id ON lms_enrollments(course_id);

CREATE TABLE IF NOT EXISTS lms_quizzes (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id    UUID        NOT NULL REFERENCES lms_courses(id) ON DELETE CASCADE,
  title        TEXT        NOT NULL CHECK (length(trim(title)) > 0),
  pass_percent INTEGER     NOT NULL DEFAULT 60 CHECK (pass_percent BETWEEN 0 AND 100),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE lms_quizzes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lms_quizzes: select of published course"
  ON lms_quizzes FOR SELECT USING (
    EXISTS (SELECT 1 FROM lms_courses c WHERE c.id = course_id AND c.published)
  );

CREATE INDEX idx_lms_quizzes_course_id ON lms_quizzes(course_id);

-- Questions hold the answer key. RLS is enabled with NO policies on purpose:
-- only API routes (service role) read them, so correct answers never reach the browser.
CREATE TABLE IF NOT EXISTS lms_questions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id     UUID        NOT NULL REFERENCES lms_quizzes(id) ON DELETE CASCADE,
  position    INTEGER     NOT NULL DEFAULT 0,
  type        TEXT        NOT NULL CHECK (type IN ('single', 'multiple', 'true_false', 'short_text')),
  prompt      TEXT        NOT NULL CHECK (length(trim(prompt)) > 0),
  options     JSONB,
  correct     JSONB       NOT NULL,
  points      NUMERIC     NOT NULL DEFAULT 1 CHECK (points > 0),
  explanation TEXT
);

ALTER TABLE lms_questions ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_lms_questions_quiz_id ON lms_questions(quiz_id, position);

-- Attempts are written only by the API (service role) after server-side grading,
-- so there is intentionally no INSERT policy: clients cannot forge scores.
CREATE TABLE IF NOT EXISTS lms_attempts (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quiz_id    UUID        NOT NULL REFERENCES lms_quizzes(id) ON DELETE CASCADE,
  answers    JSONB       NOT NULL,
  score      NUMERIC     NOT NULL,
  max_score  NUMERIC     NOT NULL,
  percent    NUMERIC     NOT NULL,
  passed     BOOLEAN     NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE lms_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lms_attempts: select own"
  ON lms_attempts FOR SELECT USING (auth.uid() = user_id);

CREATE INDEX idx_lms_attempts_user_quiz ON lms_attempts(user_id, quiz_id, created_at DESC);

-- Sample data (safe to re-run)
INSERT INTO lms_courses (id, title, description, level, published) VALUES
  ('11111111-1111-4111-8111-111111111111',
   'Tiếng Anh giao tiếp cơ bản',
   'Chào hỏi, cảm ơn và những câu giao tiếp đầu tiên cho người mới bắt đầu.',
   'A1', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO lms_quizzes (id, course_id, title, pass_percent) VALUES
  ('22222222-2222-4222-8222-222222222222',
   '11111111-1111-4111-8111-111111111111',
   'Kiểm tra bài 1: Chào hỏi', 60)
ON CONFLICT (id) DO NOTHING;

INSERT INTO lms_questions (id, quiz_id, position, type, prompt, options, correct, points, explanation) VALUES
  ('33333333-3333-4333-8333-000000000001', '22222222-2222-4222-8222-222222222222', 1, 'single',
   '"Hello" nghĩa là gì?', '["Xin chào","Tạm biệt","Cảm ơn"]', '[0]', 1, '"Hello" dùng để chào hỏi.'),
  ('33333333-3333-4333-8333-000000000002', '22222222-2222-4222-8222-222222222222', 2, 'multiple',
   'Chọn tất cả các câu chào hỏi.', '["Hi","Goodbye","Good morning","Thank you"]', '[0,2]', 1, '"Hi" và "Good morning" là lời chào.'),
  ('33333333-3333-4333-8333-000000000003', '22222222-2222-4222-8222-222222222222', 3, 'true_false',
   '"Thanks" có nghĩa là "cảm ơn".', '["Đúng","Sai"]', '[0]', 1, '"Thanks" là cách nói ngắn của "Thank you".'),
  ('33333333-3333-4333-8333-000000000004', '22222222-2222-4222-8222-222222222222', 4, 'short_text',
   'Viết "cảm ơn" bằng tiếng Anh.', NULL, '["thank you","thanks"]', 1, 'Đáp án: Thank you / Thanks.')
ON CONFLICT (id) DO NOTHING;
