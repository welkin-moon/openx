import test from "node:test";
import assert from "node:assert/strict";
import { HttpError, readBytes, readJson } from "../packages/worker-kit/index.js";

test("readJson enforces byte limits for multibyte JSON", async () => {
  const request = new Request("https://example.invalid", {
    method: "POST",
    body: JSON.stringify({ value: "月" })
  });

  await assert.rejects(readJson(request, 13), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 413);
    return true;
  });
});

test("readBytes stops chunked bodies after the configured limit", async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2, 3]));
      controller.enqueue(new Uint8Array([4, 5, 6]));
      controller.close();
    }
  });
  const request = new Request("https://example.invalid", { method: "POST", body, duplex: "half" });

  await assert.rejects(readBytes(request, 5), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 413);
    return true;
  });
});

test("readJson rejects malformed UTF-8 as bad JSON", async () => {
  const request = new Request("https://example.invalid", {
    method: "POST",
    body: new Uint8Array([0xc3, 0x28])
  });

  await assert.rejects(readJson(request), (error) => {
    assert.ok(error instanceof HttpError);
    assert.equal(error.status, 400);
    assert.equal(error.code, "bad_json");
    return true;
  });
});
