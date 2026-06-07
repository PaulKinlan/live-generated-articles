# live-generated-articles

For any web platform topic, ship a known article skeleton instantly, then generate
each section independently and patch it into place the moment it is ready, out of
order, using Chrome's [Declarative Partial Updates](https://developer.chrome.com/blog/declarative-partial-updates).
The reader sees a normal, correctly ordered article assembling itself live. Once
finished, the render is cached so later loads are static and in order.

It is the generation-time companion to [gendn](https://github.com/PaulKinlan/gendn),
and an application of the `05-islands` pattern from
[declarative-partial-updates-experiments](https://github.com/PaulKinlan/declarative-partial-updates-experiments):
the server races several slow async sources and flushes `<template for>` blocks in
completion order. Here the slow sources are LLM agents instead of database queries.

## How it works

1. The page ships immediately as a skeleton: a `<?start name="...">…<?end>` placeholder
   per section (summary, why, API reference, examples, in-Chrome, full sample, related).
2. The server holds the connection open and runs every section generator in parallel.
3. As each section finishes, it flushes `<template for="section-id">…</template>`. Chrome's
   DPU patches it into the matching placeholder, wherever it sits on the page.
4. A code sample takes far longer than the intro, so sections land out of order, but the
   article always reads top to bottom correctly.
5. When all sections are in, the finished document is reassembled in order and cached
   (Deno KV). The next visitor gets it statically, instantly, no generation.

## Backend

Generation runs through [agent-do](https://github.com/PaulKinlan/agent-do) (one agent per
section) driven by Claude Sonnet. Set the key to go live:

```sh
export ANTHROPIC_API_KEY=sk-ant-...
deno task start
# optional: export MODEL=claude-sonnet-4-6   (default)
```

Without a key it runs in **demo mode**: canned section content with realistic delays, so
the out-of-order streaming effect is visible with no cost. Demo mode imports zero npm deps.

## A finished example

[`samples/css-anchor-positioning.html`](samples/css-anchor-positioning.html) is a real render
captured from a live run (agent-do + Sonnet). On boot the server seeds any file in `samples/` into
the cache, so a fresh deploy serves it at `/a/css-anchor-positioning` with no generation. In that run
the summary landed in ~5s and the full code sample took ~66s, yet both slotted into the right place.

## Run

```sh
deno task dev      # watch mode, http://localhost:8000
deno task start    # plain
deno task check    # type-check
```

Open `http://localhost:8000`, type a topic, and watch the sections fill in. Reload the
same topic to get the cached, in-order render.

## Deploy (Deno Deploy)

Push to GitHub and link the repo. Set `ANTHROPIC_API_KEY` in the project's environment
variables for live generation. Deno KV is available automatically and holds the render cache.

## Routes

- `/` — enter a topic; lists previously generated articles.
- `/article?topic=...` — stream a fresh article (or replay the cache). Add `&fresh` to force regeneration.
- `/a/<slug>` — a cached article by slug.

## Layout

```
server.ts          routing + the streaming article response
lib/article.ts     section definitions, skeleton shell, template-for patches, static reassembly
lib/generate.ts    section generation: agent-do + Sonnet (live) or canned (demo)
lib/cache.ts       render cache (Deno KV, with in-memory dev fallback)
lib/streaming.ts   ReadableStream-backed streaming response helper
public/styles.css  editorial styling
```

Made by [Paul Kinlan](https://paul.kinlan.me/).
