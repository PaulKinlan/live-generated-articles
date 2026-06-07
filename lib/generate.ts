// Section generation. Two modes:
//   live  — agent-do agent loop driven by Claude Sonnet (when ANTHROPIC_API_KEY is set)
//   demo  — canned content with realistic delays, so the streaming / out-of-order
//           DPU effect is visible with no key and no cost.
//
// agent-do is imported dynamically so demo mode pulls in zero npm dependencies.

import { sleep } from "./streaming.ts";
import { escapeHtml, type Section } from "./article.ts";

export type Mode = "live" | "demo";

export function mode(): Mode {
  return Deno.env.get("ANTHROPIC_API_KEY") ? "live" : "demo";
}

const MODEL = Deno.env.get("MODEL") ?? "claude-sonnet-4-6";

function systemPrompt(topic: string): string {
  return [
    `You are writing one section of a reference article about the web platform feature: "${topic}".`,
    `Return a single self-contained HTML fragment only. No <html>, <head>, <body>, no markdown fences, no commentary.`,
    `Do not include the section heading or title; the page already renders it. Start directly with the content.`,
    `Use simple semantic HTML: <p>, <ul>/<li>, <dl>/<dt>/<dd>, <table>, and <pre><code> for code.`,
    `Be accurate and concrete. If you are unsure of a detail, say so briefly rather than inventing specifics.`,
    `Keep it tight: this is one section among several, not the whole article.`,
  ].join(" ");
}

// Live path: one agent-do agent per section, Sonnet under the hood.
async function generateLive(topic: string, section: Section): Promise<string> {
  const { createAgent } = await import("agent-do");
  const { createAnthropic } = await import("@ai-sdk/anthropic");
  const anthropic = createAnthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const agent = createAgent({
    id: `section-${section.id}`,
    name: `section-${section.id}`,
    model: anthropic(MODEL),
    systemPrompt: systemPrompt(topic),
  });
  const out = await agent.run(
    `Write the "${section.title}" section. ${section.brief}`,
  );
  return typeof out === "string" ? out : String(out);
}

// Demo path: plausible canned content per section, with a delay that mimics the
// real spread (a full code sample takes much longer than the intro).
function generateDemo(topic: string, section: Section): Promise<string> {
  const t = escapeHtml(topic);
  const bodies: Record<string, string> = {
    intro:
      `<p><strong>${t}</strong> is a web platform capability that lets pages do more with less code. This summary was the first section to finish, which is why it filled in before the others.</p>`,
    why:
      `<p>Before <strong>${t}</strong>, developers reached for workarounds: extra JavaScript, libraries, or hacks that did not quite fit. It was added to the platform to make the common case simple and the result consistent across the web.</p>`,
    api: `<dl>
  <dt><code>${t} (longhand)</code></dt><dd>The primary entry point, with sensible defaults.</dd>
  <dt><code>options</code></dt><dd>An object that tunes the behaviour for advanced cases.</dd>
  <dt><code>events</code></dt><dd>Fires as state changes so you can react without polling.</dd>
</dl>
<p class="demo-note">In live mode this section is derived from the specification.</p>`,
    examples: `<p>A basic use:</p>
<pre><code>// minimal example of ${t}
element.doTheThing({ enabled: true });</code></pre>
<p>Reacting to changes:</p>
<pre><code>element.addEventListener("change", (e) =&gt; {
  console.log("new state", e.detail);
});</code></pre>`,
    implementation:
      `<p>Shipped in a recent Chrome stable release. Some surfaces may sit behind a flag or origin trial first. Cross-browser support varies; check the current Baseline status before relying on it.</p>
<p class="demo-note">In live mode this is grounded in ChromeStatus and the spec.</p>`,
    sample: `<pre><code>&lt;!doctype html&gt;
&lt;html&gt;
&lt;head&gt;&lt;title&gt;${t} sample&lt;/title&gt;&lt;/head&gt;
&lt;body&gt;
  &lt;button id="go"&gt;run ${t}&lt;/button&gt;
  &lt;output id="out"&gt;&lt;/output&gt;
  &lt;script&gt;
    document.getElementById("go").addEventListener("click", () =&gt; {
      document.getElementById("out").textContent = "ran ${t}!";
    });
  &lt;/script&gt;
&lt;/body&gt;
&lt;/html&gt;</code></pre>
<p class="demo-note">The full sample is deliberately the slowest section to finish — yet it slotted into the right place when it arrived.</p>`,
    related: `<ul>
  <li><strong>A related feature</strong> — solves an adjacent problem.</li>
  <li><strong>Another primitive</strong> — often used together with ${t}.</li>
</ul>`,
  };
  const html = bodies[section.id] ?? `<p>Section: ${escapeHtml(section.title)}.</p>`;
  return sleep(section.demoDelayMs).then(() => html);
}

export async function generateSection(
  topic: string,
  section: Section,
  m: Mode,
): Promise<string> {
  try {
    return m === "live" ? await generateLive(topic, section) : await generateDemo(topic, section);
  } catch (err) {
    console.error(`section "${section.id}" failed`, err);
    return `<p class="error">This section could not be generated (${
      escapeHtml(String((err as Error)?.message ?? err))
    }). The rest of the article is unaffected.</p>`;
  }
}
