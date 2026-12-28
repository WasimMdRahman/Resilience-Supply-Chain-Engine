"use client";

import React, { useEffect, useRef, useState } from "react";
import { MessageSquare, Send, X } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "Which SKU needs urgent action?",
  "Top disruption risk?",
  "How to protect margins?",
];

export default function OperationsCopilotWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  const sendQuestion = async (overrideText?: string) => {
    const q = (overrideText ?? input).trim();
    if (!q || sending) return;

    const prevHistory = messages.slice(-6);
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    setSending(true);

    try {
      const res = await apiFetch<{ answer: string; engine: string }>("/api/ai/copilot", {
        method: "POST",
        body: JSON.stringify({
          question: q,
          history: prevHistory,
        }),
      });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.answer || "No response received." },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err?.message || "Could not reach Operations Copilot. Please try again.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-40">
      {open && (
        <div className="mb-3 w-[340px] sm:w-[370px] h-[440px] rounded-xl bg-[#0A0A0A] border border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
          {/* Minimal Header */}
          <div className="px-4 py-3 border-b border-zinc-900 flex items-center justify-between">
            <span className="text-xs font-semibold text-white tracking-tight">
              Operations Copilot
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-zinc-500 hover:text-white transition-colors"
              aria-label="Close copilot"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-end space-y-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => sendQuestion(prompt)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-black border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-300 hover:text-white transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : (
              <>
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] px-3 py-2 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === "user"
                          ? "bg-white text-black font-medium"
                          : "bg-black border border-zinc-800 text-zinc-200"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="px-3 py-2 rounded-lg bg-black border border-zinc-800 text-xs text-zinc-500 font-mono">
                      ...
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="p-3 border-t border-zinc-900 flex items-center gap-2 bg-black"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your store..."
              className="flex-1 px-3 py-2 rounded-md bg-[#0A0A0A] border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="p-2 rounded-md bg-white hover:bg-zinc-200 disabled:bg-zinc-900 disabled:text-zinc-600 text-black transition-colors shrink-0"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Monochrome Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle Operations Copilot"
        className="ml-auto w-11 h-11 rounded-full bg-white hover:bg-zinc-200 text-black shadow-2xl flex items-center justify-center transition-transform active:scale-95"
      >
        {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
      </button>
    </div>
  );
}
