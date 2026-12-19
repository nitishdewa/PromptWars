"use client";

import { CheckCircle2, RefreshCw, Send } from "lucide-react";
import { ChatMessage } from "@/types/review";

const SUGGESTED_PROMPTS = [
  "Which months drained me most, and why?",
  "Where is my evidence thinnest or missing?",
  "Which turning point actually changed my trajectory the most?",
  "I disagree with the biggest blind spot—give more nuance for the delivery pressure we faced.",
];

interface ChatTabProps {
  messages: ChatMessage[];
  question: string;
  onQuestionChange: (value: string) => void;
  onSendQuestion: (customQuestion?: string) => void;
  loadingChat: boolean;
}

export function ChatTab({
  messages,
  question,
  onQuestionChange,
  onSendQuestion,
  loadingChat,
}: ChatTabProps) {
  return (
    <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-4">
      <div className="space-y-1.5">
        <h3 className="text-sm font-semibold">Ask Anything or Challenge Conclusions</h3>
        <p className="text-xs text-slate-300">
          Every answer cites specific artifacts and admits thin evidence. Push back on any
          conclusion to reshape your saved reflection.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loadingChat}
            onClick={() => onSendQuestion(prompt)}
            className="text-xs text-left px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation history"
        className="space-y-3 max-h-[28rem] overflow-y-auto pr-1"
      >
        {messages.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-8">
            No questions asked yet. Pick a prompt above or type your own below.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`p-3 rounded-lg text-xs leading-relaxed ${
              m.role === "user"
                ? "bg-indigo-600/20 border border-indigo-500/30 ml-8"
                : "bg-slate-950 border border-slate-800 mr-8"
            }`}
          >
            <span className="sr-only">{m.role === "user" ? "You:" : "Analyst:"}</span>
            <p className="text-slate-100 whitespace-pre-wrap">{m.content}</p>
            {m.reshaped && (
              <span className="inline-flex items-center gap-1 mt-2 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                Conclusion reshaped & saved
              </span>
            )}
            {m.citations && m.citations.length > 0 && (
              <ul className="mt-2 pt-2 border-t border-slate-800 space-y-1">
                {m.citations.map((c, i) => (
                  <li key={`${c.source}-${i}`} className="text-[11px] text-slate-300">
                    • <strong className="text-indigo-300">{c.source}:</strong> {c.excerpt}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {loadingChat && (
          <p role="status" className="text-xs text-slate-300 flex items-center gap-1.5">
            <RefreshCw
              className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Checking your evidence with Gemini...
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSendQuestion();
        }}
        className="flex gap-2"
      >
        <label htmlFor="chat-question-input" className="sr-only">
          Ask a question about your year or challenge a conclusion
        </label>
        <input
          id="chat-question-input"
          maxLength={2000}
          value={question}
          onChange={(e) => onQuestionChange(e.target.value)}
          placeholder="Ask anything about your year, or challenge a conclusion..."
          className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-indigo-500"
        />
        <button
          type="submit"
          disabled={!question.trim() || loadingChat}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-medium text-white flex items-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" /> Ask
        </button>
      </form>
    </div>
  );
}
