// LMS quiz grading — pure functions, no I/O, no framework imports.
// Kept dependency-free so it can run under plain Node (tests/lms/grading.test.mjs).

export type QuestionType = "single" | "multiple" | "true_false" | "short_text";

// A choice answer is option indexes; a short_text answer is a string.
export type QuizAnswer = number | number[] | string | null | undefined;

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  // single / true_false: [correctIndex]; multiple: all correct indexes;
  // short_text: list of accepted strings.
  correct: Array<number | string>;
  points?: number;
  explanation?: string | null;
}

export interface QuestionResult {
  questionId: string;
  correct: boolean;
  earned: number;
  points: number;
  explanation: string | null;
}

export interface QuizResult {
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  results: QuestionResult[];
}

export const DEFAULT_PASS_PERCENT = 60;

export function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[!-\/:-@\[-`{-~\u2018\u2019\u201C\u201D]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function questionPoints(q: QuizQuestion): number {
  return typeof q.points === "number" && Number.isFinite(q.points) && q.points > 0 ? q.points : 1;
}

function toIndexSet(values: unknown): Set<number> | null {
  if (!Array.isArray(values)) return null;
  const set = new Set<number>();
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0) return null;
    set.add(v);
  }
  return set;
}

export function isAnswerCorrect(q: QuizQuestion, answer: QuizAnswer): boolean {
  switch (q.type) {
    case "single":
    case "true_false": {
      const expected = q.correct[0];
      return (
        typeof answer === "number" &&
        Number.isInteger(answer) &&
        typeof expected === "number" &&
        answer === expected
      );
    }
    case "multiple": {
      const given = toIndexSet(answer);
      const expected = toIndexSet(q.correct);
      if (!given || !expected || expected.size === 0 || given.size !== expected.size) return false;
      return Array.from(expected).every((i) => given.has(i));
    }
    case "short_text": {
      if (typeof answer !== "string") return false;
      const given = normalizeText(answer);
      if (!given) return false;
      return q.correct.some((c) => typeof c === "string" && normalizeText(c) === given);
    }
    default:
      return false;
  }
}

export function gradeQuiz(
  questions: QuizQuestion[],
  answers: Record<string, QuizAnswer>,
  passPercent: number = DEFAULT_PASS_PERCENT,
): QuizResult {
  let score = 0;
  let maxScore = 0;
  const results: QuestionResult[] = [];

  for (const q of questions) {
    const points = questionPoints(q);
    const correct = isAnswerCorrect(q, answers[q.id]);
    const earned = correct ? points : 0;
    score += earned;
    maxScore += points;
    results.push({
      questionId: q.id,
      correct,
      earned,
      points,
      explanation: q.explanation ?? null,
    });
  }

  const percent = maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;
  return { score, maxScore, percent, passed: maxScore > 0 && percent >= passPercent, results };
}

// Validates untrusted client input before grading. Returns null when the shape is invalid.
export function parseAnswers(
  raw: unknown,
  questions: QuizQuestion[],
): Record<string, QuizAnswer> | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const ids = new Set(questions.map((q) => q.id));
  const out: Record<string, QuizAnswer> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ids.has(key)) return null;
    if (value === null || value === undefined) continue;
    if (typeof value === "number" && Number.isInteger(value)) out[key] = value;
    else if (typeof value === "string" && value.length <= 500) out[key] = value;
    else if (Array.isArray(value) && value.length <= 20 && value.every((v) => Number.isInteger(v))) {
      out[key] = value as number[];
    } else return null;
  }
  return out;
}
