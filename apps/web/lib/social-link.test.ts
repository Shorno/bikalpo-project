import assert from "node:assert/strict";
import test from "node:test";
import { socialLink } from "./social-link";

test("a user name becomes the full address", () => {
  assert.equal(
    socialLink("facebook", "rahim.uddin"),
    "https://www.facebook.com/rahim.uddin",
  );
  assert.equal(
    socialLink("instagram", " @rahim_uddin "),
    "https://www.instagram.com/rahim_uddin",
  );
});

test("a copied link keeps the profile and drops the rest", () => {
  assert.equal(
    socialLink("facebook", "https://m.facebook.com/rahim.uddin/?ref=share"),
    "https://www.facebook.com/rahim.uddin",
  );
  assert.equal(
    socialLink("facebook", "facebook.com/profile.php?id=1000123&sk=about"),
    "https://www.facebook.com/profile.php?id=1000123",
  );
  assert.equal(
    socialLink("instagram", "http://instagram.com/rahim?igsh=abc"),
    "https://www.instagram.com/rahim",
  );
});

test("anything else is no link", () => {
  for (const text of [
    "",
    null,
    "Rahim Uddin",
    "facebook.com",
    "https://example.com/rahim",
    "https://facebook.com.example.com/rahim",
    "javascript:alert(1)",
  ]) {
    assert.equal(socialLink("facebook", text), null, String(text));
  }
});
