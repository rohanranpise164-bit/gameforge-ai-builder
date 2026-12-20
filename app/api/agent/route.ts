import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MODEL_OPTIONS = new Set([
  "z-ai/glm-5.3:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
]);

type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
};

type SearchHit = { title: string; url: string; description?: string };

function allowedOrigins() {
  return (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function corsHeaders(origin: string | null) {
  const headers = new Headers();
  if (origin && allowedOrigins().includes(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Vary", "Origin");
  }
  return headers;
}

function jsonResponse(request: Request, body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: corsHeaders(request.headers.get("origin")) });
}

export async function OPTIONS(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins().includes(origin)) {
    return new NextResponse(null, { status: 403 });
  }
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}

const tools = [
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the web for a game development topic.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "github_search",
      description: "Find open-source game projects on GitHub.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function runTool(name: string, args: Record<string, unknown>) {
  const query = typeof args.query === "string" ? args.query.trim().slice(0, 250) : "";
  if (!query) return { error: "A non-empty query is required." };

  if (name === "web_search") {
    const url = new URL("https://api.duckduckgo.com/");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("no_html", "1");
    url.searchParams.set("skip_disambig", "1");
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Web search returned HTTP ${response.status}.`);
    const data: unknown = await response.json();
    if (!isRecord(data)) return [];
    const hits: SearchHit[] = [];
    if (typeof data.AbstractText === "string" && typeof data.AbstractURL === "string") {
      hits.push({ title: String(data.Heading || query), url: data.AbstractURL, description: data.AbstractText });
    }
    const related = Array.isArray(data.RelatedTopics) ? data.RelatedTopics : [];
    for (const topic of related) {
      if (!isRecord(topic)) continue;
      if (typeof topic.FirstURL === "string" && typeof topic.Text === "string") {
        hits.push({ title: topic.Text.slice(0, 120), url: topic.FirstURL, description: topic.Text });
      } else if (Array.isArray(topic.Topics)) {
        for (const child of topic.Topics) {
          if (isRecord(child) && typeof child.FirstURL === "string" && typeof child.Text === "string") {
            hits.push({ title: child.Text.slice(0, 120), url: child.FirstURL, description: child.Text });
          }
        }
      }
    }
    return hits.slice(0, 6);
  }

  if (name === "github_search") {
    const url = new URL("https://api.github.com/search/repositories");
    url.searchParams.set("q", query);
    url.searchParams.set("sort", "stars");
    url.searchParams.set("per_page", "6");
    const response = await fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`GitHub search returned HTTP ${response.status}.`);
    const data: unknown = await response.json();
    if (!isRecord(data) || !Array.isArray(data.items)) return [];
    return data.items.slice(0, 6).flatMap((item) => {
      if (!isRecord(item) || typeof item.html_url !== "string" || typeof item.full_name !== "string") return [];
      return [{
        name: item.full_name,
        url: item.html_url,
        stars: typeof item.stargazers_count === "number" ? item.stargazers_count : 0,
        description: typeof item.description === "string" ? item.description : "",
      }];
    });
  }

  return { error: "Unknown tool." };
}

function systemPrompt(mode: unknown, engine: unknown, genre: unknown) {
  if (mode === "game") {
    const gameEngine = typeof engine === "string" ? engine : "HTML Canvas";
    const gameGenre = typeof genre === "string" ? genre : "Arcade";
    return `You are GameForge, a practical game prototyping agent. Create a playable ${gameGenre} game for ${gameEngine}. Use web_search or github_search when research would improve the result. For the final response, return one complete, self-contained HTML document in a single html fenced code block. It must include its own CSS and JavaScript, have clear controls and a restart option, and work without external assets or dependencies. Keep it small, polished, and playable. Do not claim to have tested it.`;
  }
  return "You are GameForge Core, a helpful AI agent for building games and apps. Use web_search or github_search when current information or project references would help. Explain your approach clearly, link to sources you used, and provide practical code when requested. Never claim to have run or verified code.";
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(request.url).origin !== origin && !allowedOrigins().includes(origin)) {
    return jsonResponse(request, { error: "Cross-origin requests are not allowed." }, 403);
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return jsonResponse(request, { error: "Set OPENROUTER_API_KEY in the backend environment." }, 503);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonResponse(request, { error: "Request body must be valid JSON." }, 400);
  }

  if (!isRecord(input) || typeof input.prompt !== "string" || !input.prompt.trim()) {
    return jsonResponse(request, { error: "Enter a prompt before running the agent." }, 400);
  }
  if (input.prompt.length > 12_000) {
    return jsonResponse(request, { error: "Prompts must be 12,000 characters or fewer." }, 413);
  }
  const model = typeof input.model === "string" && MODEL_OPTIONS.has(input.model)
    ? input.model
    : "z-ai/glm-5.3:free";
  const useTools = input.useTools !== false;
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt(input.mode, input.engine, input.genre) },
    { role: "user", content: input.prompt.trim() },
  ];
  const activity: string[] = [];

  try {
    for (let step = 0; step < 5; step++) {
      const lastStep = step === 4 || !useTools;
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "GameForge AI Studio",
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: input.mode === "game" ? 6000 : 3000,
          ...(useTools
            ? { tools, tool_choice: lastStep ? "none" : "auto" }
            : {}),
        }),
        signal: AbortSignal.timeout(90_000),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const detail = isRecord(result) && isRecord(result.error) && typeof result.error.message === "string"
          ? result.error.message
          : `OpenRouter returned HTTP ${response.status}.`;
        return jsonResponse(request, { error: detail }, response.status >= 500 ? 502 : 400);
      }
      if (!isRecord(result) || !Array.isArray(result.choices) || !isRecord(result.choices[0])) {
        throw new Error("The model returned an unexpected response.");
      }
      const choice = result.choices[0];
      const message = isRecord(choice.message) ? choice.message : null;
      if (!message) throw new Error("The model returned an empty response.");
      const content = typeof message.content === "string" ? message.content : "";
      const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];

      if (toolCalls.length === 0 || lastStep) {
        return jsonResponse(request, { content, activity, model });
      }

      const assistantMessage: ChatMessage = { role: "assistant", content };
      for (const call of toolCalls) {
        if (!isRecord(call) || typeof call.id !== "string" || !isRecord(call.function)) continue;
        const name = call.function.name;
        if (typeof name !== "string" || !["web_search", "github_search"].includes(name)) continue;
        let args: Record<string, unknown> = {};
        try {
          const parsed: unknown = JSON.parse(String(call.function.arguments || "{}"));
          if (isRecord(parsed)) args = parsed;
        } catch {
          args = {};
        }
        assistantMessage.tool_calls = [
          ...(assistantMessage.tool_calls || []),
          {
            id: call.id,
            type: "function",
            function: { name, arguments: JSON.stringify(args) },
          },
        ];
        activity.push(name === "web_search" ? "Searched the web" : "Searched GitHub");
        let output: unknown;
        try {
          output = await runTool(name, args);
        } catch (error) {
          output = { error: error instanceof Error ? error.message : "Tool request failed." };
        }
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(output).slice(0, 12_000),
        });
      }
      if (!assistantMessage.tool_calls?.length) {
        return jsonResponse(request, { content, activity, model });
      }
      messages.splice(messages.length - assistantMessage.tool_calls.length, 0, assistantMessage);
    }
    return jsonResponse(request, { error: "The agent reached its step limit without a final answer." }, 502);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The AI request failed.";
    return jsonResponse(request, { error: message }, 502);
  }
}
