// Run: node tests/lms/grading.test.mjs
import assert from "node:assert/strict";
import {
  gradeQuiz,
  isAnswerCorrect,
  normalizeText,
  parseAnswers,
} from "../../src/lib/lms/grading.ts";

const questions = [
  { id: "q1", type: "single", prompt: "Hello = ?", options: ["Xin chào", "Tạm biệt", "Cảm ơn"], correct: [0], points: 2 },
  { id: "q2", type: "multiple", prompt: "Greetings", options: ["Hi", "Bye", "Hello", "Thanks"], correct: [0, 2] },
  { id: "q3", type: "true_false", prompt: "'Thanks' means cảm ơn", options: ["True", "False"], correct: [0] },
  { id: "q4", type: "short_text", prompt: "Cảm ơn in English?", correct: ["thank you", "thanks"], explanation: "Thank you" },
];

// normalizeText
assert.equal(normalizeText("  Thank,   YOU! "), "thank you");

// single
assert.equal(isAnswerCorrect(questions[0], 0), true);
assert.equal(isAnswerCorrect(questions[0], 1), false);
assert.equal(isAnswerCorrect(questions[0], "0"), false);
assert.equal(isAnswerCorrect(questions[0], undefined), false);
assert.equal(isAnswerCorrect(questions[0], [0]), false);

// multiple: exact set, order/dupes irrelevant, partial or extra is wrong
assert.equal(isAnswerCorrect(questions[1], [2, 0]), true);
assert.equal(isAnswerCorrect(questions[1], [0, 0, 2]), true);
assert.equal(isAnswerCorrect(questions[1], [0]), false);
assert.equal(isAnswerCorrect(questions[1], [0, 1, 2]), false);
assert.equal(isAnswerCorrect(questions[1], []), false);

// short_text: case/punctuation insensitive, any accepted answer
assert.equal(isAnswerCorrect(questions[3], "Thank you!"), true);
assert.equal(isAnswerCorrect(questions[3], "THANKS"), true);
assert.equal(isAnswerCorrect(questions[3], "thank"), false);
assert.equal(isAnswerCorrect(questions[3], ""), false);

// full quiz: 2 + 1 + 1 + 1 = 5 points
const perfect = gradeQuiz(questions, { q1: 0, q2: [0, 2], q3: 0, q4: "thanks" });
assert.equal(perfect.score, 5);
assert.equal(perfect.maxScore, 5);
assert.equal(perfect.percent, 100);
assert.equal(perfect.passed, true);

// weighted points: only q1 (2/5 = 40%) -> fail at default 60
const partial = gradeQuiz(questions, { q1: 0 });
assert.equal(partial.score, 2);
assert.equal(partial.percent, 40);
assert.equal(partial.passed, false);
assert.equal(gradeQuiz(questions, { q1: 0 }, 40).passed, true);
assert.equal(partial.results.find((r) => r.questionId === "q4").explanation, "Thank you");

// empty quiz never passes
const empty = gradeQuiz([], {});
assert.deepEqual([empty.maxScore, empty.percent, empty.passed], [0, 0, false]);

// invalid points fall back to 1
assert.equal(gradeQuiz([{ ...questions[2], points: -3 }], { q3: 0 }).maxScore, 1);

// parseAnswers: rejects unknown ids and bad shapes, drops nulls
assert.deepEqual(parseAnswers({ q1: 0, q2: [0, 2], q4: "x", q3: null }, questions), { q1: 0, q2: [0, 2], q4: "x" });
assert.equal(parseAnswers({ nope: 1 }, questions), null);
assert.equal(parseAnswers({ q1: { a: 1 } }, questions), null);
assert.equal(parseAnswers([1], questions), null);
assert.equal(parseAnswers({ q1: 1.5 }, questions), null);

console.log("OK");
