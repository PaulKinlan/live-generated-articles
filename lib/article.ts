// The article shape. One known skeleton for every topic; each section is an
// island that the generator fills independently and out of order.

export interface Section {
  id: string;
  title: string;
  // One-line description shown to the model and used to build its prompt.
  brief: string;
  // Roughly how long this section takes to produce. Used in demo mode to mimic
  // the real spread (a code sample takes far longer than an intro), and shown
  // as a hint in the UI.
  demoDelayMs: number;
  // How many skeleton lines to draw in the placeholder.
  skeletonLines: number;
}

// Order here is reading order. Generation order is whatever finishes first.
export const SECTIONS: Section[] = [
  {
    id: "intro",
    title: "Summary",
    brief:
      "A two or three sentence plain-language summary of what this is and what it does. No preamble.",
    demoDelayMs: 900,
    skeletonLines: 3,
  },
  {
    id: "why",
    title: "Why it exists",
    brief: "One short paragraph on the problem this solves and why it was added to the platform.",
    demoDelayMs: 1600,
    skeletonLines: 4,
  },
  {
    id: "api",
    title: "API reference",
    brief:
      "The shape of the API derived from the specification: the properties, methods, or syntax, each with a one-line description. Use a definition list or a small table.",
    demoDelayMs: 3200,
    skeletonLines: 6,
  },
  {
    id: "examples",
    title: "Examples",
    brief:
      "Two or three short, realistic usage examples drawn from common use cases, each with a sentence of context and a code block.",
    demoDelayMs: 4200,
    skeletonLines: 6,
  },
  {
    id: "implementation",
    title: "In Chrome",
    brief:
      "What actually shipped in Chrome: the milestone, whether it is behind a flag or origin trial, and any known limitations. Note cross-browser support if known.",
    demoDelayMs: 2600,
    skeletonLines: 4,
  },
  {
    id: "sample",
    title: "Full sample",
    brief:
      "One complete, self-contained, runnable HTML sample that demonstrates the feature end to end. Return it inside a single pre/code block.",
    demoDelayMs: 6500,
    skeletonLines: 8,
  },
  {
    id: "related",
    title: "Related",
    brief:
      "A short list of closely related platform features or topics, each as a single bullet with a sentence on how it relates.",
    demoDelayMs: 1800,
    skeletonLines: 3,
  },
];

export function slugify(topic: string): string {
  return topic
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function skeleton(lines: number): string {
  let out = "";
  for (let i = 0; i < lines; i++) {
    const w = i === lines - 1 ? "60%" : i % 2 ? "92%" : "100%";
    out += `<div class="sk" style="width:${w}"></div>`;
  }
  return out;
}

// The document head + everything up to and including the section placeholders.
// No closing </body></html>; those are flushed after the patches.
export function shell(topic: string, mode: "live" | "demo"): string {
  const safe = escapeHtml(topic);
  const badge = mode === "live"
    ? `<span class="badge live">generating live with agent-do + Sonnet</span>`
    : `<span class="badge demo">demo mode (canned content, no API key set)</span>`;
  const islands = SECTIONS.map(
    (s) => `
    <section class="section" id="sec-${s.id}">
      <h2>${escapeHtml(s.title)}</h2>
      <div class="body">
        <?start name="${s.id}">${skeleton(s.skeletonLines)}<?end>
      </div>
    </section>`,
  ).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safe} — live-generated article</title>
  <link rel="stylesheet" href="/public/styles.css">
</head>
<body>
<main>
  <p class="crumbs"><a href="/">&larr; new article</a></p>
  <header class="lede-block">
    <p class="eyebrow">live-generated reference ${badge}</p>
    <h1>${safe}</h1>
    <p class="lede">This page shipped instantly as a skeleton. Each section is written independently and patched into place the moment it is ready, out of order, using <a href="https://developer.chrome.com/blog/declarative-partial-updates" target="_blank" rel="noopener">Declarative Partial Updates</a>. Watch the sections fill in.</p>
  </header>
${islands}
  <footer class="byline">generated article · made with <a href="https://github.com/PaulKinlan/agent-do" target="_blank" rel="noopener">agent-do</a> · <a href="https://paul.kinlan.me/" target="_blank" rel="noopener">Paul Kinlan</a></footer>
</main>`;
}

export const SHELL_SUFFIX = `\n</body>\n</html>\n`;

// A patch for one finished section.
export function patch(id: string, html: string): string {
  return `<template for="${id}">${html}</template>\n`;
}

// Reassemble a finished, in-order static document from the collected section
// HTML, so cached re-loads serve a normal article with no streaming.
export function staticDocument(topic: string, sections: Record<string, string>): string {
  const safe = escapeHtml(topic);
  const body = SECTIONS.map(
    (s) => `
    <section class="section" id="sec-${s.id}">
      <h2>${escapeHtml(s.title)}</h2>
      <div class="body">${sections[s.id] ?? ""}</div>
    </section>`,
  ).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safe} — generated article</title>
  <link rel="stylesheet" href="/public/styles.css">
</head>
<body>
<main>
  <p class="crumbs"><a href="/">&larr; new article</a></p>
  <header class="lede-block">
    <p class="eyebrow">generated reference <span class="badge cached">cached render</span></p>
    <h1>${safe}</h1>
    <p class="lede">A previously generated article, served statically and in order. The first visitor watched this assemble live, section by section, out of order.</p>
  </header>
${body}
  <footer class="byline">generated article · made with <a href="https://github.com/PaulKinlan/agent-do" target="_blank" rel="noopener">agent-do</a> · <a href="https://paul.kinlan.me/" target="_blank" rel="noopener">Paul Kinlan</a></footer>
</main>
</body>
</html>
`;
}
