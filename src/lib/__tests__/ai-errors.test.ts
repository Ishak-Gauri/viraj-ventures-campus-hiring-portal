import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyAiError, isOutOfCredit, isPermanentAiError, OUT_OF_CREDIT_MESSAGE } from "../ai/ai-errors";

const apiErr = (status: number, code: string | null, message: string) => Object.assign(new Error(message), { status, code, error: { code, message } });

test("no credit left is reported as credits finished, whatever shape OpenAI uses", () => {
  const cases = [
    apiErr(429, "insufficient_quota", "You exceeded your current quota, please check your plan and billing details."),
    apiErr(403, null, "You exceeded your current quota, please check your plan and billing details."),
    apiErr(400, "billing_hard_limit_reached", "Billing hard limit has been reached"),
    { status: 429, error: { code: "insufficient_quota", message: "quota" } },
  ];
  for (const e of cases) {
    assert.equal(isOutOfCredit(e), true);
    assert.equal(friendlyAiError(e), OUT_OF_CREDIT_MESSAGE);
    assert.equal(isPermanentAiError(e), true);
  }
});

test("other OpenAI errors keep their own messages", () => {
  assert.match(friendlyAiError(apiErr(401, "invalid_api_key", "Incorrect API key provided: sk-abc123456789")), /key is wrong/);
  assert.match(friendlyAiError(apiErr(404, "model_not_found", "The model `gpt-x` does not exist")), /cannot use the selected model/);
  assert.match(friendlyAiError(apiErr(429, "rate_limit_exceeded", "Rate limit reached for requests")), /rate limit/i);
  assert.equal(isPermanentAiError(apiErr(429, "rate_limit_exceeded", "Rate limit reached")), false);
  assert.ok(!friendlyAiError(new Error("boom sk-abcdefghijkl")).includes("abcdefghijkl")); // key never shown
});

test("any model: access errors, unsupported parameters and fallbacks", async () => {
  const { isModelAccessError, unsupportedParam, fallbackModels, isChatModel } = await import("../ai/ai-errors");
  assert.equal(isModelAccessError(apiErr(403, "model_not_found", "Project `proj_x` does not have access to model `gpt-4.1-mini`")), true);
  assert.equal(isModelAccessError(apiErr(404, null, "The model `gpt-9` does not exist or you do not have access to it.")), true);
  assert.equal(isModelAccessError(apiErr(429, "insufficient_quota", "You exceeded your current quota")), false);
  assert.equal(unsupportedParam(apiErr(400, "unsupported_value", "Unsupported value: 'temperature' does not support 0 with this model. Only the default (1) value is supported.")), "temperature");
  assert.equal(unsupportedParam(apiErr(400, "unsupported_parameter", "Unsupported parameter: 'max_completion_tokens' is not supported with this model. Use 'max_tokens' instead.")), "max_completion_tokens");
  assert.equal(unsupportedParam(apiErr(400, null, "Invalid parameter: 'response_format' of type 'json_schema' is not supported with this model.")), "response_format");
  assert.equal(unsupportedParam(apiErr(400, null, "Some other bad request")), null);
  assert.deepEqual(fallbackModels("gpt-4.1-mini", ["gpt-4o", "whisper-1", "gpt-4o-mini", "text-embedding-3-small", "gpt-4o-mini-2024-07-18"]), ["gpt-4o-mini", "gpt-4o", "gpt-4o-mini-2024-07-18"]);
  assert.equal(fallbackModels("gpt-4.1-mini", null)[0], "gpt-4o-mini");
  assert.equal(isChatModel("gpt-4o-realtime-preview"), false);
  assert.equal(isChatModel("o3-mini"), true);
});
