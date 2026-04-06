"use server";

export async function getSystemPrompt() {
  const prompt = process.env.NEXT_PUBLIC_SYSTEM_PROMPT;

  if (!prompt) {
    console.warn("SYSTEM_PROMPT environment variable is missing.");
    return "You are a helpful AI assistant."; // Minimal fallback to prevent crashes if not set yet
  }

  return prompt;
}
