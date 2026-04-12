import Groq from "groq-sdk";
import type { ChatCompletionMessageParam } from "groq-sdk/resources/chat/completions";

type IncomingMessage = {
  role?: unknown;
  content?: unknown;
};

type ValidIncomingMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function POST(req: Request) {
  try {
    const { messages, userMessage } = await req.json();

    const apiKey =
      process.env.NEXT_PUBLIC_GROQ_API_KEY || process.env.GROQ_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "Groq API key is missing." }),
        { status: 500 },
      );
    }
    const configuredSystemPrompt = process.env.NEXT_PUBLIC_SYSTEM_PROMPT;
    if (!configuredSystemPrompt) {
      return new Response(
        JSON.stringify({
          error: "NEXT_PUBLIC_SYSTEM_PROMPT environment variable is missing.",
        }),
        { status: 500 },
      );
    }

    const groq = new Groq({ apiKey });

    const validMessages = (Array.isArray(messages) ? messages : []).filter(
      (m: unknown): m is ValidIncomingMessage => {
        const content = (m as IncomingMessage)?.content;
        const role = (m as IncomingMessage)?.role;
        return (
          typeof content === "string" &&
          content.trim() !== "" &&
          (role === "user" || role === "assistant")
        );
      },
    );
    const normalizedUserMessage =
      typeof userMessage === "string" ? userMessage : "";
    const hasUserMessage = normalizedUserMessage.trim() !== "";

    const responseFormattingInstructions =
      "\n\nResponse format requirements:\n- Use clear markdown structure.\n- Prefer short section headings, bullets, and emphasis where useful.\n- Use fenced code blocks for code snippets.\n- Keep output readable and well-spaced.";

    const chatMessages: ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: `${configuredSystemPrompt}${responseFormattingInstructions}`,
      },
    ];

    for (const m of validMessages) {
      chatMessages.push({
        role: m.role,
        content: m.content,
      });
    }

    if (hasUserMessage) {
      chatMessages.push({ role: "user", content: normalizedUserMessage });
    }

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: chatMessages,
      temperature: 0.7,
      stream: true,
    });

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of response) {
            const firstChoice = chunk.choices[0];
            const text = firstChoice?.delta?.content;
            if (typeof text === "string" && text.length > 0) {
              controller.enqueue(new TextEncoder().encode(text));
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("Chat API Error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "An error occurred" }),
      { status: 500 },
    );
  }
}
