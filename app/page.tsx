"use client";

import { useRef, useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Send,
  Bot,
  User,
  Info,
  Target,
  Plus,
  Brain,
  Wrench,
  Sparkles,
  CheckCircle2,
  Copy,
  Check,
  AlertCircle,
  HelpCircle,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const extractText = (node: any): string => {
  if (typeof node === "string") return node;
  if (typeof node === "number") return node.toString();
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && node.props && node.props.children) {
    return extractText(node.props.children);
  }
  return "";
};

const stripPrefix = (
  children: React.ReactNode,
  prefix: string,
): React.ReactNode => {
  if (typeof children === "string") {
    return children.startsWith(prefix)
      ? children.slice(prefix.length).trim()
      : children;
  }
  if (Array.isArray(children)) {
    const newChildren = [...children];
    if (
      typeof newChildren[0] === "string" &&
      newChildren[0].startsWith(prefix)
    ) {
      newChildren[0] = newChildren[0].slice(prefix.length).trim();
    }
    return newChildren;
  }
  return children;
};

const parseMessageContent = (content: string) => {
  const match = content.match(/\[\s*Level:\s*(FOGGY|POINTED|LOADED)\s*\]/i);

  if (match) {
    const classification = match[1].toUpperCase();
    const cleanContent = content.replace(match[0], "").trim();
    return { classification, cleanContent };
  }

  return { classification: null, cleanContent: content };
};

const extractPromptToCopy = (text: string, classification: string | null) => {
  if (classification === "LOADED") {
    const match = text.match(
      /Improved prompt\s*[─-]*\s*([\s\S]*?)(?=\n\s*What changed and why|\n\s*[A-Z][a-z]+ [─-]+|$)/i,
    );
    if (match) return match[1].trim();
  } else if (classification === "POINTED") {
    const match = text.match(
      /SHOW THE IMPROVED VERSION\s*[-─]*\s*([\s\S]*?)(?=\n\s*HIGHLIGHT THE HIGHEST-LEVERAGE CHANGE|\n\s*[A-Z][a-z]+ [─-]+|$)/i,
    );
    if (match) return match[1].trim();
  }
  return text;
};

export default function PromptLensDashboard() {
  const [session, setSession] = useState({ mounted: false, id: "" });
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const newId = crypto.randomUUID();
      setSession({ mounted: true, id: newId });
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const startNewSession = () => {
    setMessages([]);
    setSession((prev) => ({ ...prev, id: crypto.randomUUID() }));
    setError(null);
    setInput("");
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: input.trim(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);
    setError(null);

    try {
      if (supabase && session.id) {
        try {
          await supabase.from("messages").insert({
            session_id: session.id,
            role: "user",
            content: userMessage.content,
          });
        } catch (dbError) {
          console.warn("Failed to save message to database:", dbError);
        }
      }

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, userMessage: userMessage.content }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to generate response");
      }

      const assistantMessageId = crypto.randomUUID();
      let assistantContent = "";

      setMessages((prev) => [
        ...prev,
        { id: assistantMessageId, role: "assistant", content: "" },
      ]);

      if (!res.body) throw new Error("No response body");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        assistantContent += text;

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMessageId
              ? { ...m, content: assistantContent }
              : m,
          ),
        );
      }

      if (supabase && session.id) {
        try {
          await supabase.from("messages").insert({
            session_id: session.id,
            role: "assistant",
            content: assistantContent,
          });
        } catch (dbError) {
          console.warn("Failed to save message to database:", dbError);
        }
      }
    } catch (err: any) {
      console.error("Error in chat:", err);
      setError(err.message || "An error occurred.");
    } finally {
      setIsLoading(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (input.trim()) handleSubmit(e);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-white text-slate-900 font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white/80 backdrop-blur-xl sticky top-0 z-50">
        <button
          onClick={startNewSession}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Target className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight font-display text-slate-900">
              Thinking
              <span className="text-emerald-600 font-medium italic">Buddy</span>
            </h1>
          </div>
        </button>

        <Button
          variant="outline"
          size="sm"
          className="h-8 px-3 text-[9px] font-black uppercase tracking-widest gap-2 border-slate-200 bg-white hover:bg-slate-50"
          onClick={startNewSession}
        >
          <Plus className="w-3 h-3" />
          New Session
        </Button>
      </header>

      <main className="flex-1 flex flex-col overflow-hidden relative">
        <div className="flex-1 overflow-y-auto scroll-smooth">
          <div className="max-w-3xl mx-auto p-4 md:p-6 space-y-8">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center space-y-4 pt-4 pb-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center shadow-sm">
                  <Bot className="w-6 h-6 text-emerald-600" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h2 className="text-lg font-black tracking-tighter uppercase font-display">
                    Let&apos;s Think Together
                  </h2>
                  <p className="text-slate-500 text-xs font-medium leading-relaxed">
                    Start thinking with me below. I&apos;ll help you clarify
                    your ideas and refine your approach.
                  </p>
                  <div className="flex items-start gap-2 p-3 mt-2 rounded-xl bg-emerald-50/50 border border-emerald-100 text-left">
                    <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      <strong>Goal:</strong> A thinking partner who helps you
                      move from confusion to clarity to action. I&apos;ll read
                      beneath the surface, challenge your framing, and push you
                      toward the right approach.
                    </p>
                  </div>
                </div>

                <div className="w-full max-w-3xl mt-4 grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
                  {[
                    {
                      title: "Architecture",
                      prompt:
                        "I need to choose between a monolith and microservices for our new app, but the team is split.",
                    },
                    {
                      title: "Career Move",
                      prompt:
                        "I'm feeling stuck in my current role as a PM, but I don't know if I should switch companies or switch to engineering.",
                    },
                    {
                      title: "Team Conflict",
                      prompt:
                        "My lead engineer keeps shooting down my product ideas in meetings. I want to confront him but keep it professional.",
                    },
                    {
                      title: "Product Launch",
                      prompt:
                        "We're launching our new B2B tool in two weeks. I have a checklist but it feels like we're missing a cohesive narrative.",
                    },
                  ].map((example, i) => (
                    <button
                      key={i}
                      onClick={() => setInput(example.prompt)}
                      className="text-left p-3 rounded-xl border border-slate-200 bg-white hover:border-emerald-500/50 hover:shadow-md transition-all group flex flex-col gap-1.5"
                    >
                      <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600">
                        {example.title}
                      </span>
                      <span className="text-[11px] text-slate-600 leading-relaxed line-clamp-2 group-hover:text-slate-900 transition-colors">
                        &quot;{example.prompt}&quot;
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((m) => {
                  if (m.role === "user") {
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={m.id}
                        className="flex justify-end"
                      >
                        <div className="max-w-[85%] p-3.5 rounded-2xl bg-emerald-50 border border-emerald-100">
                          <div className="flex items-center gap-2 mb-2">
                            <User className="w-3 h-3 text-emerald-600" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600">
                              Your Input
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap font-mono">
                            {m.content}
                          </p>
                        </div>
                      </motion.div>
                    );
                  }

                  if (!m.content) {
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={m.id}
                        className="flex justify-start"
                      >
                        <div className="max-w-[85%] p-4 md:p-5 rounded-3xl bg-slate-50 border border-slate-100 animate-pulse space-y-3">
                          <div className="flex items-center gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600">
                              Thinking Diagnostic In Progress...
                            </span>
                          </div>
                          <div className="h-3 bg-slate-200 rounded w-64" />
                          <div className="h-3 bg-slate-200 rounded w-48" />
                        </div>
                      </motion.div>
                    );
                  }

                  const { classification, cleanContent } = parseMessageContent(
                    m.content,
                  );
                  const promptToCopy = extractPromptToCopy(
                    cleanContent,
                    classification,
                  );

                  return (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      key={m.id}
                      className="flex justify-start"
                    >
                      <div className="w-full max-w-[95%] p-4 md:p-5 rounded-3xl bg-white border border-slate-100 shadow-lg relative">
                        {classification && (
                          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                              <div
                                className={cn(
                                  "w-10 h-10 rounded-xl flex items-center justify-center",
                                  classification === "FOGGY"
                                    ? "bg-amber-500/10"
                                    : classification === "POINTED"
                                      ? "bg-blue-500/10"
                                      : "bg-emerald-500/10",
                                )}
                              >
                                {classification === "FOGGY" ? (
                                  <Brain className="w-5 h-5 text-amber-600" />
                                ) : classification === "POINTED" ? (
                                  <Wrench className="w-5 h-5 text-blue-600" />
                                ) : (
                                  <Sparkles className="w-5 h-5 text-emerald-600" />
                                )}
                              </div>
                              <div>
                                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                  Classification
                                </h3>
                                <p
                                  className={cn(
                                    "text-sm font-bold uppercase tracking-tight",
                                    classification === "FOGGY"
                                      ? "text-amber-600"
                                      : classification === "POINTED"
                                        ? "text-blue-600"
                                        : "text-emerald-600",
                                  )}
                                >
                                  {classification}
                                </p>
                              </div>
                            </div>

                            {promptToCopy && promptToCopy !== cleanContent && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  navigator.clipboard.writeText(promptToCopy)
                                }
                                className="h-8 px-3 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:text-slate-900 bg-white"
                              >
                                <Copy className="w-3.5 h-3.5 mr-1.5" />
                                Copy Prompt
                              </Button>
                            )}
                          </div>
                        )}

                        <div className="prose prose-slate prose-sm max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-a:text-blue-600 prose-p:leading-relaxed prose-pre:bg-slate-50 prose-pre:text-slate-800 prose-pre:border prose-pre:border-slate-200 prose-pre:shadow-sm">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              h2: ({ node, ...props }) => {
                                const text = extractText(props.children);
                                let icon = <Target className="w-4 h-4" />;

                                if (text.toLowerCase().includes("score")) {
                                  icon = (
                                    <Target className="w-4 h-4 text-emerald-500" />
                                  );
                                } else if (
                                  text.toLowerCase().includes("assumption")
                                ) {
                                  icon = (
                                    <AlertCircle className="w-4 h-4 text-amber-500" />
                                  );
                                } else if (
                                  text.toLowerCase().includes("failure")
                                ) {
                                  icon = (
                                    <Shield className="w-4 h-4 text-rose-500" />
                                  );
                                } else if (
                                  text.toLowerCase().includes("improved prompt")
                                ) {
                                  icon = (
                                    <Sparkles className="w-4 h-4 text-blue-500" />
                                  );
                                }

                                return (
                                  <div className="flex items-center gap-2 mt-5 mb-3 pb-2 border-b border-slate-100">
                                    {icon}
                                    <h2
                                      className="text-xs font-black uppercase tracking-widest text-slate-800 m-0"
                                      {...props}
                                    />
                                  </div>
                                );
                              },
                              h3: ({ node, ...props }) => (
                                <h3
                                  className="text-slate-800 font-bold mt-4 mb-2 text-sm uppercase tracking-wide"
                                  {...props}
                                />
                              ),
                              strong: ({ node, ...props }) => (
                                <strong
                                  className="font-bold text-slate-900"
                                  {...props}
                                />
                              ),
                              ul: ({ node, ...props }) => (
                                <ul
                                  className="space-y-1.5 my-3 list-none pl-0"
                                  {...props}
                                />
                              ),
                              li: ({ node, ...props }) => (
                                <li
                                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                                  {...props}
                                >
                                  <span className="text-emerald-500 mt-0.5 shrink-0">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  </span>
                                  <span className="text-sm text-slate-700 leading-relaxed">
                                    {props.children}
                                  </span>
                                </li>
                              ),
                              blockquote: ({ node, ...props }) => (
                                <blockquote
                                  className="my-4 p-4 rounded-2xl bg-slate-50 border-l-4 border-emerald-500 text-slate-700 italic shadow-sm"
                                  {...props}
                                />
                              ),
                              pre: ({ node, ...props }) => (
                                <pre
                                  className="p-4 rounded-2xl bg-slate-900 text-emerald-400 font-mono text-sm leading-relaxed overflow-x-auto my-4 shadow-lg"
                                  {...props}
                                />
                              ),
                              p: ({ node, ...props }) => {
                                const text = extractText(props.children).trim();

                                if (
                                  text.includes("real problem here isn't") ||
                                  text.startsWith("I think the real problem")
                                ) {
                                  return (
                                    <div className="my-4 text-base font-medium text-slate-800 leading-snug">
                                      {props.children}
                                    </div>
                                  );
                                }

                                if (text.startsWith("My working hypothesis:")) {
                                  return (
                                    <div className="my-4 p-4 rounded-2xl bg-amber-50/50 border border-amber-100/50 relative overflow-hidden">
                                      <div className="absolute top-0 left-0 w-1 h-full bg-amber-400" />
                                      <h4 className="text-[10px] font-black uppercase tracking-widest text-amber-600 mb-1.5 flex items-center gap-2">
                                        <Brain className="w-3.5 h-3.5" />
                                        Working Hypothesis
                                      </h4>
                                      <p className="text-sm text-amber-900/80 leading-relaxed italic">
                                        {stripPrefix(
                                          props.children,
                                          "My working hypothesis:",
                                        )}
                                      </p>
                                    </div>
                                  );
                                }

                                if (
                                  text.startsWith(
                                    "The way you've framed this assumes",
                                  ) ||
                                  text.startsWith(
                                    "The way you've set this up assumes",
                                  )
                                ) {
                                  return (
                                    <div className="my-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-700 leading-relaxed flex gap-3 items-start">
                                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                                      <div>{props.children}</div>
                                    </div>
                                  );
                                }

                                if (
                                  text.endsWith("?") &&
                                  !text.includes("My working hypothesis:")
                                ) {
                                  return (
                                    <div className="my-4 p-4 rounded-2xl bg-blue-50/50 border border-blue-100/50 flex gap-3 items-start shadow-sm">
                                      <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0 text-blue-600 shadow-sm border border-blue-100">
                                        <HelpCircle className="w-3.5 h-3.5" />
                                      </div>
                                      <p className="text-sm text-blue-900/80 font-medium leading-relaxed pt-0.5">
                                        {props.children}
                                      </p>
                                    </div>
                                  );
                                }

                                if (
                                  text.startsWith("If your answer confirms") ||
                                  text.startsWith(
                                    "If that's wrong, correct it",
                                  ) ||
                                  text.startsWith("If your answer")
                                ) {
                                  return (
                                    <div className="mt-4 pt-4 border-t border-slate-100 flex items-start gap-2.5">
                                      <Target className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                                      <p className="text-sm text-slate-600 font-medium leading-relaxed">
                                        {props.children}
                                      </p>
                                    </div>
                                  );
                                }

                                if (
                                  text.includes("Clarity:") &&
                                  text.includes("Total:")
                                ) {
                                  return (
                                    <div className="my-4 p-4 rounded-2xl bg-slate-900 text-emerald-400 font-mono text-sm shadow-lg overflow-x-auto whitespace-pre-wrap">
                                      {props.children}
                                    </div>
                                  );
                                }

                                // Default paragraph
                                return (
                                  <p
                                    className="my-3 text-sm text-slate-700 leading-relaxed"
                                    {...props}
                                  />
                                );
                              },
                            }}
                          >
                            {cleanContent}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Floating Input Area */}
        <div className="p-4 bg-gradient-to-t from-white via-white to-transparent">
          <div className="max-w-3xl mx-auto relative">
            <form
              ref={formRef}
              onSubmit={handleSubmit}
              className="relative bg-white rounded-2xl border border-slate-200 focus-within:border-emerald-500/50 transition-all shadow-xl"
            >
              <Textarea
                value={input}
                onChange={handleInputChange}
                onKeyDown={onKeyDown}
                placeholder="Start thinking with me..."
                className="w-full min-h-[80px] max-h-[200px] resize-none p-4 pb-14 bg-transparent border-none focus-visible:ring-0 shadow-none text-xs font-mono leading-relaxed placeholder:text-slate-400"
              />
              <div className="absolute bottom-3 right-3 flex items-center gap-3">
                <div className="text-[8px] font-mono text-slate-400 uppercase hidden sm:block">
                  {input.length} chars
                </div>
                <Button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  size="sm"
                  className="h-9 px-5 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-widest text-[10px] rounded-xl transition-all active:scale-95 disabled:opacity-50 shadow-lg shadow-emerald-500/20"
                >
                  {isLoading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <div className="flex items-center gap-2">
                      <Send className="w-3.5 h-3.5" />
                      Analyze
                    </div>
                  )}
                </Button>
              </div>
            </form>
            <p className="mt-4 text-center text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">
              Turn messy thoughts into clear direction
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
