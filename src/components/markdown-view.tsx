"use client";

import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return <code key={i}>{tok.slice(1, -1)}</code>;
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export function MarkdownView({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (key: string) => {
    if (!listItems) return;
    const Tag = listItems.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={key}>
        {listItems.items.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </Tag>
    );
    listItems = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${idx}`);
      return;
    }
    if (line.startsWith("# ")) {
      flushList(`list-${idx}`);
      blocks.push(<h1 key={idx}>{renderInline(line.slice(2))}</h1>);
      return;
    }
    if (line.startsWith("## ")) {
      flushList(`list-${idx}`);
      blocks.push(<h2 key={idx}>{renderInline(line.slice(3))}</h2>);
      return;
    }
    if (line.startsWith("### ")) {
      flushList(`list-${idx}`);
      blocks.push(<h3 key={idx}>{renderInline(line.slice(4))}</h3>);
      return;
    }
    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (!listItems || listItems.ordered) {
        flushList(`list-${idx}`);
        listItems = { ordered: false, items: [] };
      }
      listItems.items.push(ulMatch[1]);
      return;
    }
    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (!listItems || !listItems.ordered) {
        flushList(`list-${idx}`);
        listItems = { ordered: true, items: [] };
      }
      listItems.items.push(olMatch[1]);
      return;
    }
    flushList(`list-${idx}`);
    blocks.push(<p key={idx}>{renderInline(line)}</p>);
  });

  flushList("list-end");

  return <div className="rules-prose space-y-2">{blocks}</div>;
}
