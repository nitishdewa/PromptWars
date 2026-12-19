"use client";

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("*") && token.endsWith("*")) {
      return (
        <em key={idx} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-indigo-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function renderHeading(level: 1 | 2 | 3, offset: number, text: string, key: number) {
  const clamped = Math.min(6, level + offset) as 1 | 2 | 3 | 4 | 5 | 6;
  const Tag = `h${clamped}` as const;
  const className =
    level === 1
      ? "text-xl font-bold tracking-tight text-white"
      : level === 2
        ? "border-b border-slate-800 pb-1 pt-3 text-base font-semibold text-indigo-300"
        : "pt-2 text-sm font-semibold text-indigo-200";

  return (
    <Tag key={key} className={className}>
      {renderInline(text)}
    </Tag>
  );
}

/**
 * Renders a safe subset of Markdown strictly as React elements (no dangerouslySetInnerHTML).
 * Use headingOffset so embedded stories maintain a valid document heading hierarchy.
 */
export function SafeMarkdown({
  content,
  headingOffset = 0,
}: {
  content: string;
  headingOffset?: number;
}) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={`list-${keyBase}`}
        className={`space-y-1.5 pl-5 text-sm text-slate-200 leading-relaxed ${
          isOrdered ? "list-decimal" : "list-disc"
        }`}
      >
        {listItems.map((item, i) => (
          <li key={i}>{renderInline(item.text)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(idx);
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(idx);
      listItems.push({ ordered: true, text: orderedMatch[1] });
      return;
    }

    flushList(idx);

    if (line.startsWith("### ")) {
      blocks.push(renderHeading(3, headingOffset, line.slice(4), idx));
      return;
    }
    if (line.startsWith("## ")) {
      blocks.push(renderHeading(2, headingOffset, line.slice(3), idx));
      return;
    }
    if (line.startsWith("# ")) {
      blocks.push(renderHeading(1, headingOffset, line.slice(2), idx));
      return;
    }
    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={idx}
          className="border-l-2 border-indigo-500/70 bg-slate-900/60 px-3 py-2 text-sm italic text-slate-300"
        >
          {renderInline(line.slice(2))}
        </blockquote>
      );
      return;
    }
    if (line === "---" || line === "***") {
      blocks.push(<hr key={idx} className="border-slate-800 my-2" />);
      return;
    }

    blocks.push(
      <p key={idx} className="text-sm leading-relaxed text-slate-200">
        {renderInline(line)}
      </p>
    );
  });

  flushList(lines.length);

  return <article className="space-y-3">{blocks}</article>;
}
