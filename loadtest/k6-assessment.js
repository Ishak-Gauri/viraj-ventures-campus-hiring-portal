// k6 load test — simulates candidates registering, starting, autosaving and submitting.
//   k6 run -e BASE=https://staging.example.com -e DRIVE=demo-drive loadtest/k6-assessment.js
// Run against STAGING with EMAIL_ENABLED=false and a test OPENAI key / AI disabled.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE || "http://localhost:3000";
const DRIVE = __ENV.DRIVE || "demo-drive";
const PEAK = Number(__ENV.PEAK || 20000);

export const options = {
  scenarios: {
    candidates: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "5m", target: PEAK }, // everyone logs in within ~5 minutes
        { duration: "20m", target: PEAK }, // sustained exam load
        { duration: "2m", target: 0 },
      ],
      gracefulRampDown: "60s",
    },
  },
  thresholds: {
    "http_req_duration{name:save}": ["p(95)<2000"], // SRD §9.1: saves under 2s
    "http_req_duration{name:start}": ["p(95)<3000"],
    http_req_failed: ["rate<0.01"],
  },
};

const json = { headers: { "Content-Type": "application/json" } };

export default function () {
  const id = `${__VU}-${__ITER}-${Date.now()}`;
  const reg = http.post(
    `${BASE}/api/candidate/register`,
    JSON.stringify({
      driveCode: DRIVE,
      rollNumber: `LT${id}`,
      fullName: `Load Test ${__VU}`,
      email: `lt-${id}@example.test`,
      mobile: "9876543210",
      college: "Load Test College",
      course: "B.Tech",
      graduationYear: 2027,
      consent: true,
    }),
    { ...json, tags: { name: "register" } },
  );
  check(reg, { registered: (r) => r.status === 200 });
  if (reg.status !== 200) return sleep(5);

  const start = http.post(`${BASE}/api/attempt/start`, JSON.stringify({ acknowledged: true }), { ...json, tags: { name: "start" } });
  check(start, { started: (r) => r.status === 200 });

  const state = http.get(`${BASE}/api/attempt/state`, { tags: { name: "state" } });
  if (!check(state, { state: (r) => r.status === 200 })) return;
  const questions = state.json("questions") || [];
  const seq = {};

  // Answer each question with realistic think time; save every change.
  for (const q of questions) {
    sleep(5 + Math.random() * 15);
    seq[q.id] = (seq[q.id] || 0) + 1;
    const item =
      q.type === "SUBJECTIVE"
        ? { id: q.id, answerText: "A process has its own memory space while threads share memory within a process.", seq: seq[q.id] }
        : { id: q.id, answerOptionIds: [q.options[Math.floor(Math.random() * q.options.length)].id], seq: seq[q.id] };
    const res = http.post(`${BASE}/api/attempt/save`, JSON.stringify({ items: [item] }), { ...json, tags: { name: "save" } });
    check(res, { saved: (r) => r.status === 200 });
  }

  const sub = http.post(`${BASE}/api/attempt/submit`, JSON.stringify({ reason: "CANDIDATE" }), { ...json, tags: { name: "submit" } });
  check(sub, { submitted: (r) => r.status === 200 });
}
