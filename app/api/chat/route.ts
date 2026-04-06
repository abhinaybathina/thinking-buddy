import { GoogleGenAI } from "@google/genai";
import { getSystemPrompt } from "../../actions";

export async function POST(req: Request) {
  try {
    const { messages, userMessage } = await req.json();

    const apiKey =
      process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "Gemini API key is missing." }),
        { status: 500 },
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const validMessages = messages.filter((m: any) => m.content.trim() !== "");
    const chatContents: any[] = [];

    for (const m of validMessages) {
      const role = m.role === "user" ? "user" : "model";
      if (
        chatContents.length > 0 &&
        chatContents[chatContents.length - 1].role === role
      ) {
        chatContents[chatContents.length - 1].parts[0].text +=
          "\n\n" + m.content;
      } else {
        chatContents.push({
          role,
          parts: [{ text: m.content }],
        });
      }
    }

    if (
      chatContents.length > 0 &&
      chatContents[chatContents.length - 1].role === "user"
    ) {
      chatContents[chatContents.length - 1].parts[0].text +=
        "\n\n" + userMessage;
    } else {
      chatContents.push({
        role: "user",
        parts: [{ text: userMessage }],
      });
    }

    const systemPrompt = await getSystemPrompt();

    const response = await ai.models.generateContentStream({
      model: "gemini-3-flash-preview",
      contents: chatContents,
      config: {
        systemInstruction: systemPrompt,
        maxOutputTokens: 2000,
      },
    });

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of response) {
            if (chunk.text) {
              controller.enqueue(new TextEncoder().encode(chunk.text));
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
