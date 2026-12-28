"use client";

import { useState } from "react";
import { ChevronRight, FileCode2, Folder, FolderOpen } from "lucide-react";
import type { TreeNode } from "@/lib/code-tree";

function Rows({ nodes, depth, opened, current, onToggle, onOpen }: { nodes: TreeNode[]; depth: number; opened: Set<string>; current: string | null; onToggle: (path: string) => void; onOpen: (path: string) => void }) {
  return (
    <ul>
      {nodes.map((node) => {
        const open = opened.has(node.path);
        const active = node.path === current;
        const Icon = node.children ? (open ? FolderOpen : Folder) : FileCode2;
        return (
          <li key={node.path}>
            <button
              type="button"
              aria-expanded={node.children ? open : undefined}
              aria-current={active || undefined}
              onClick={() => (node.children ? onToggle(node.path) : onOpen(node.path))}
              className={`flex min-h-11 w-full items-center gap-2 pr-3 text-left text-sm lg:min-h-9 ${active ? "bg-accent-soft font-semibold text-accent" : "text-muted hover:bg-card-hover hover:text-foreground"}`}
              style={{ paddingLeft: 12 + depth * 14 }}
            >
              {node.children ? <ChevronRight size={14} aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`} /> : <span className="w-3.5 shrink-0" />}
              <Icon size={15} aria-hidden className="shrink-0" />
              <span className="min-w-0 truncate">{node.name}</span>
            </button>
            {node.children && open && <Rows nodes={node.children} depth={depth + 1} opened={opened} current={current} onToggle={onToggle} onOpen={onOpen} />}
          </li>
        );
      })}
    </ul>
  );
}

const parents = (path: string | null) => (path ? path.split("/").slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join("/")) : []);

export function FileTree({ nodes, current, onOpen }: { nodes: TreeNode[]; current: string | null; onOpen: (path: string) => void }) {
  const [opened, setOpened] = useState(() => new Set(parents(current)));
  const toggle = (path: string) => setOpened((before) => {
    const next = new Set(before);
    if (!next.delete(path)) next.add(path);
    return next;
  });
  return <Rows nodes={nodes} depth={0} opened={opened} current={current} onToggle={toggle} onOpen={onOpen} />;
}
