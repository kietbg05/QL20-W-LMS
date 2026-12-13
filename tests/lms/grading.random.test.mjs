// Randomized check of the grader against an independent oracle. Seeded, so reproducible.
// Run: node tests/lms/grading.random.test.mjs [iterations]
import assert from "node:assert/strict";
import { gradeQuiz } from "../../src/lib/lms/grading.ts";

let seed = 20261213;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const int = (n) => Math.floor(rnd() * n);
const N = Number(process.argv[2]) || 5000;

const WORDS = ["thank you", "thanks", "hello", "good morning", "goodbye"];
let totalQ = 0, totalCorrect = 0, passed = 0, perfect = 0, zero = 0;

for (let it = 0; it < N; it++) {
  const questions = [];
  const answers = {};
  let expectScore = 0, expectMax = 0;

  for (let i = 0, n = 1 + int(8); i < n; i++) {
    const id = `q${i}`;
    const points = 1 + int(5);
    const type = ["single", "multiple", "true_false", "short_text"][int(4)];
    const wantCorrect = rnd() < 0.5;
    expectMax += points;
    totalQ++;
    let q, isRight;

    if (type === "short_text") {
      const accepted = [WORDS[int(WORDS.length)]];
      q = { id, type, prompt: "p", correct: accepted, points };
      if (wantCorrect) { answers[id] = ` ${accepted[0].toUpperCase()}!! `; isRight = true; }
      else { answers[id] = accepted[0] + " zzz"; isRight = false; }
    } else if (type === "multiple") {
      const size = 3 + int(4);
      const correct = [...Array(size).keys()].filter(() => rnd() < 0.5);
      if (correct.length === 0) correct.push(0);
      q = { id, type, prompt: "p", options: Array(size).fill("o"), correct, points };
      if (wantCorrect) { answers[id] = [...correct].sort(() => rnd() - 0.5); isRight = true; }
      else {
        const wrong = new Set(correct);
        const flip = int(size);
        wrong.has(flip) ? wrong.delete(flip) : wrong.add(flip);
        answers[id] = [...wrong];
        isRight = false;
      }
    } else {
      const size = type === "true_false" ? 2 : 2 + int(4);
      const correctIdx = int(size);
      q = { id, type, prompt: "p", options: Array(size).fill("o"), correct: [correctIdx], points };
      if (wantCorrect) { answers[id] = correctIdx; isRight = true; }
      else { answers[id] = (correctIdx + 1 + int(size - 1)) % size; isRight = false; }
    }

    if (rnd() < 0.08) { delete answers[id]; isRight = false; } // unanswered
    if (isRight) { expectScore += points; totalCorrect++; }
    questions.push(q);
  }

  const passPercent = [0, 50, 60, 80, 100][int(5)];
  const r = gradeQuiz(questions, answers, passPercent);
  const pct = Math.round((expectScore / expectMax) * 1000) / 10;

  assert.equal(r.score, expectScore, `score @${it}`);
  assert.equal(r.maxScore, expectMax, `max @${it}`);
  assert.equal(r.percent, pct, `percent @${it}`);
  assert.equal(r.passed, pct >= passPercent, `passed @${it}`);
  assert.equal(r.results.length, questions.length);
  if (r.passed) passed++;
  if (pct === 100) perfect++;
  if (pct === 0) zero++;
}

console.log(`iterations=${N} questions=${totalQ} correct=${totalCorrect} (${((totalCorrect / totalQ) * 100).toFixed(1)}%)`);
console.log(`quizzes passed=${passed} perfect=${perfect} zero=${zero}`);
console.log("OK");
