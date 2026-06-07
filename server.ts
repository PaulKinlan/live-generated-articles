// live-generated-articles
//
// For any topic, ship a known article skeleton instantly, then generate each
// section independently and patch it into place the moment it is ready — out of
// order — using Chrome's Declarative Partial Updates. The finished render is
// cached so later loads are static and in order.
//
// Demo mode runs with no API key (canned content + delays). Set ANTHROPIC_API_KEY
// to generate live with agent-do + Claude Sonnet.

import { streamingResponse } from "./lib/streaming.ts";
import { patch, SECTIONS, shell, SHELL_SUFFIX, slugify, staticDocument } from "./lib/article.ts";
import { generateSection, mode } from "./lib/generate.ts";
import { getCached, listCached, setCached } from "./lib/cache.ts";

const PUBLIC = new URL("./public/", import.meta.url);

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

async function homePage(): Promise<string> {
  const cached = await listCached();
  const suggestions = [
    "CSS anchor positioning",
    "View Transitions",
    "Declarative Partial Updates",
    "Popover API",
    "Web GPU",
  ];
  const chips = suggestions
    .map((s) => `<a class="chip" href="/article?topic=${encodeURIComponent(s)}">${s}</a>`)
    .join(" ");
  const recent = cached.length
    ? `<section><h2>previously generated</h2><ul class="recent">${
      cached
        .map((slug) => `<li><a href="/a/${slug}">${slug.replace(/-/g, " ")}</a></li>`)
        .join("")
    }</ul></section>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>live-generated articles</title>
  <link rel="stylesheet" href="/public/styles.css">
</head>
<body>
<main>
  <header class="lede-block">
    <p class="eyebrow">declarative partial updates + agent-do · ${mode()} mode</p>
    <h1>live-generated articles</h1>
    <p class="lede">Type a web platform topic. The page ships instantly as a skeleton, then an agent writes each section and streams it into place out of order, the moment it is ready. The first visit assembles live; after that it is cached and served in order.</p>
  </header>
  <form action="/article" method="get" class="ask">
    <input type="text" name="topic" placeholder="e.g. CSS anchor positioning" autofocus required>
    <button type="submit">generate</button>
  </form>
  <p class="chips">try: ${chips}</p>
  ${recent}
  <footer class="byline">made with <a href="https://github.com/PaulKinlan/agent-do" target="_blank" rel="noopener">agent-do</a> · <a href="https://paul.kinlan.me/" target="_blank" rel="noopener">Paul Kinlan</a></footer>
</main>
</body>
</html>`;
}

// Stream a fresh article: skeleton first, then patches in completion order.
function streamArticle(topic: string): Response {
  const m = mode();
  return streamingResponse(async (write) => {
    await write(shell(topic, m));
    const collected: Record<string, string> = {};
    const pending = SECTIONS.map((section) =>
      generateSection(topic, section, m).then(async (frag) => {
        collected[section.id] = frag;
        await write(patch(section.id, frag));
      })
    );
    await Promise.all(pending);
    await write(SHELL_SUFFIX);
    // Persist the finished render for in-order static re-loads. Best effort.
    try {
      await setCached(slugify(topic), staticDocument(topic, collected));
    } catch (err) {
      console.error("cache write failed", err);
    }
  });
}

async function serveStatic(path: string): Promise<Response> {
  const name = path.replace(/^\/public\//, "");
  if (name.includes("..")) return new Response("no", { status: 400 });
  try {
    const file = await Deno.readFile(new URL(name, PUBLIC));
    const type = name.endsWith(".css") ? "text/css; charset=utf-8" : "application/octet-stream";
    return new Response(file, { headers: { "content-type": type } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path === "/") return html(await homePage());

  if (path.startsWith("/public/")) return serveStatic(path);

  // Generate (or replay cached) for a topic.
  if (path === "/article") {
    const topic = (url.searchParams.get("topic") ?? "").trim();
    if (!topic) return Response.redirect(new URL("/", url), 302);
    const cached = await getCached(slugify(topic));
    if (cached && url.searchParams.get("fresh") === null) return html(cached);
    return streamArticle(topic);
  }

  // Cached article by slug.
  if (path.startsWith("/a/")) {
    const slug = path.slice(3);
    const cached = await getCached(slug);
    if (cached) return html(cached);
    return Response.redirect(
      new URL(`/article?topic=${encodeURIComponent(slug.replace(/-/g, " "))}`, url),
      302,
    );
  }

  return new Response("Not found", { status: 404 });
}

// Seed the cache with any committed sample renders, so a fresh deploy ships with
// a finished example even before anyone generates one.
async function seedSamples(): Promise<void> {
  try {
    const dir = new URL("./samples/", import.meta.url);
    for await (const entry of Deno.readDir(dir)) {
      if (!entry.isFile || !entry.name.endsWith(".html")) continue;
      const slug = entry.name.replace(/\.html$/, "");
      if (await getCached(slug)) continue;
      await setCached(slug, await Deno.readTextFile(new URL(entry.name, dir)));
    }
  } catch (err) {
    console.warn("sample seed skipped:", (err as Error).message);
  }
}

await seedSamples();
Deno.serve({ port: Number(Deno.env.get("PORT") ?? 8000) }, handler);
