import MarkdownIt from "markdown-it";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import sql from "highlight.js/lib/languages/sql";
for (const [name, grammar] of Object.entries({
  javascript,
  typescript,
  python,
  json,
  bash,
  css,
  sql,
}))
  hljs.registerLanguage(name, grammar);

const md = new MarkdownIt({ html: false, breaks: true, linkify: true }).disable(
  "image",
);
md.validateLink = (url) => /^(https?:\/\/|mailto:)/i.test(url);
md.renderer.rules.link_open = (tokens, i, options, _env, self) => {
  tokens[i].attrSet("target", "_blank");
  tokens[i].attrSet("rel", "noopener noreferrer");
  return self.renderToken(tokens, i, options);
};
md.renderer.rules.fence = (tokens, i) => {
  const token = tokens[i];
  const language = token.info.trim().split(/\s+/)[0];
  const code =
    language && hljs.getLanguage(language)
      ? hljs.highlight(token.content, { language }).value
      : md.utils.escapeHtml(token.content);
  return (
    '<div class="note-code"><header>' +
    md.utils.escapeHtml(language || "text") +
    '<button type="button" data-copy>Copy</button></header><pre><code>' +
    code +
    "</code></pre></div>"
  );
};
md.renderer.rules.text = (tokens, i) => {
  const { meta, content } = tokens[i];
  return (meta?.checkbox ?? "") + md.utils.escapeHtml(content);
};
const marker = /^(\s*[-+*]\s+\[)([ xX])(\]\s+)/;
export function toggleLine(text: string, line: number) {
  const rows = text.split("\n");
  if (!marker.test(rows[line] ?? "")) return text;
  rows[line] = rows[line].replace(
    marker,
    (_match, left, done, right) => left + (done === " " ? "x" : " ") + right,
  );
  return rows.join("\n");
}
export function renderNote(text: string, editable: boolean) {
  const tokens = md.parse(text, {});
  const lines = text.split("\n");
  for (const token of tokens) {
    if (token.type !== "inline" || !token.map || !token.children?.length)
      continue;
    const line = token.map[0];
    const check = marker.exec(lines[line] ?? "");
    const first = token.children[0];
    if (!check || first.type !== "text" || !/^\[[ xX]\]\s/.test(first.content))
      continue;
    const checked = check[2] !== " ";
    first.meta = {
      checkbox:
        '<button type="button" role="checkbox" aria-label="Toggle line ' +
        (line + 1) +
        '" aria-checked="' +
        checked +
        '" data-line="' +
        line +
        '"' +
        (editable ? "" : " disabled") +
        ">" +
        (checked ? "☑" : "☐") +
        "</button> ",
    };
    first.content = first.content.slice(4);
  }
  return md.renderer.render(tokens, md.options, {});
}
