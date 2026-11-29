import test from "node:test";
import assert from "node:assert/strict";
import { durationLabel, bytesLabel, validWebUrl, errorLabel, errorDetails, isCancelled, canRetry, isTwitterPost, isNoVideo } from "../src/presentation.ts";

test("X posts are inspected for video while profiles stay in the gallery", () => {
  for (const link of ["https://x.com/author/status/123", "https://mobile.twitter.com/author/status/123/video/2", "https://x.com/i/web/status/123?s=20"]) {
    assert.equal(isTwitterPost(link), true, link);
  }
  for (const link of ["https://x.com/author", "https://x.com/author/media", "https://x.com/author/status/123/photo/1", "https://fake-x.com/author/status/123", "https://x.com.evil.test/author/status/123", "file:///author/status/123", "invalid"]) {
    assert.equal(isTwitterPost(link), false, link);
  }
});

test("only a confirmed absence of video opens the attachment fallback", () => {
  const failure = { code: "no_video", message: "No video in this post.", technical: "", phase: "metadata", retryable: false, retryAfter: null };
  assert.equal(isNoVideo(failure), true);
  for (const code of ["authentication", "rate_limited", "network", "extraction", "cancelled"]) {
    assert.equal(isNoVideo({ ...failure, code }), false);
  }
  assert.equal(isNoVideo("No video in this post."), false);
});

test("duration and throughput handle missing values and hour boundaries", () => {
  assert.equal(durationLabel(null), "Duration unavailable");
  assert.equal(durationLabel(65.9), "1:05");
  assert.equal(durationLabel(3661), "1:01:01");
  assert.equal(bytesLabel(1048576), "1.0 MB");
  assert.equal(bytesLabel(0.8), "1 B");
  assert.equal(bytesLabel(Number.NaN), "0 B");
});
test("only complete HTTP URLs without credentials reach the native boundary", () => {
  assert.equal(validWebUrl("https://youtube.com/watch?v=x"), true);
  for (const input of ["javascript:alert(1)", "file:///secret", "youtube.com", "https://u:p@host.com", ""]) assert.equal(validWebUrl(input), false);
});
test("actionable failures retain useful recovery guidance", () => {
  assert.match(errorLabel("ERROR: No space left on device"), /disk is full/);
  assert.match(errorLabel("Requested format is not available"), /no longer available/);
  assert.match(errorLabel("Sign in to confirm you are not a bot"), /session verification/);
});


test("source bot checks are distinct from private videos and incidental cookie hints", () => {
  assert.match(errorLabel("Sign in to confirm you're not a bot. Use --cookies for authentication."), /session verification/);
  assert.match(errorLabel("Private video. Sign in if you have access."), /requires access/);
  assert.doesNotMatch(errorLabel("Unable to download: connection reset; cookie documentation is available"), /requires access/);
});

test("native failures expose diagnostics without enabling immediate rate-limit retries", () => {
  const failure = { code: "rate_limited", message: "Wait before retrying.", technical: "HTTP Error 429", phase: "download", retryable: true, retryAfter: 120 };
  assert.equal(errorLabel(failure), failure.message);
  assert.match(errorDetails(failure), /120 seconds/);
  assert.equal(canRetry(failure), false);
  assert.equal(isCancelled({ ...failure, code: "cancelled" }), true);
  assert.match(errorLabel("HTTP Error 403"), /403/);
});
