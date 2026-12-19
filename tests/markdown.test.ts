import { expect, test } from "vitest";
import { renderNote, toggleLine } from "../src/features/items/markdown";

test("note preview escapes HTML, blocks scripts and remote images", () => {
  const html = renderNote(
    "<img src=x onerror=alert(1)> [x](javascript:alert(1)) ![pic](https://example.org/pic)",
    false,
  );
  expect(html).not.toMatch(/<img|href="javascript:/);
  expect(html).toContain("&lt;img");
  expect(renderNote("[docs](https://example.org)", false)).toContain(
    'rel="noopener noreferrer"',
  );
});
test("checkboxes target source lines outside code blocks", () => {
  const text = "**Hello**\n\n- [ ] One\n- [x] Two\n\n~~~js\n// - [ ] fake\n~~~";
  const html = renderNote(text, true);
  expect(html).toContain("<strong>Hello</strong>");
  expect(html).toContain('data-line="2"');
  expect(html.match(/data-line=/g)).toHaveLength(2);
  expect(html).toContain("hljs-comment");
  expect(toggleLine(text, 2)).toContain("- [x] One");
  expect(toggleLine(toggleLine(text, 2), 2)).toBe(text);
});
