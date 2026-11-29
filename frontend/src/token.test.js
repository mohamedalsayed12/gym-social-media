import assert from "node:assert/strict";
import test from "node:test";
import { userIdFromToken } from "./token.js";

function payload(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

test("reads the user id from a token whose payload has no padding", () => {
  const segment = payload({ sub: "42" });
  assert.equal(segment.includes("="), false);
  assert.equal(userIdFromToken(`header.${segment}.sig`), 42);
});

test("returns null when the token is not usable", () => {
  assert.equal(userIdFromToken(""), null);
  assert.equal(userIdFromToken("not-a-jwt"), null);
  assert.equal(userIdFromToken(`header.${payload({ sub: "nope" })}.sig`), null);
});
