"use client";

import { useEffect, useRef } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { format as formatSql } from "sql-formatter";
import { Check, Eraser, Save, Wand2 } from "lucide-react";
import type { Dialect, PublicProblemDetail } from "@/lib/types";
import { registerSqlSchemaCompletion } from "@/lib/monaco-sql";
import { useTheme } from "../ThemeProvider";

interface SqlEditorProps {
  value: string;
  onChange: (next: string) => void;
  dialect: Dialect;
  schema: PublicProblemDetail["schemaMetadata"];
  onRun: () => void;
  onSubmit: () => void;
  onSaveDraft: () => void;
  onClear: () => void;
  saveStatus?: "idle" | "saving" | "saved";
}

export function SqlEditor({
  value,
  onChange,
  dialect,
  schema,
  onRun,
  onSubmit,
  onSaveDraft,
  onClear,
  saveStatus = "idle",
}: SqlEditorProps) {
  const { theme } = useTheme();
  const contextRef = useRef({ schema, dialect });
  const actionsRef = useRef({ onRun, onSubmit, onSaveDraft });
  const completionDisposableRef = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => {
    contextRef.current = { schema, dialect };
  }, [schema, dialect]);

  useEffect(() => {
    actionsRef.current = { onRun, onSubmit, onSaveDraft };
  }, [onRun, onSubmit, onSaveDraft]);

  useEffect(() => {
    return () => {
      completionDisposableRef.current?.dispose();
    };
  }, []);

  const handleMount: OnMount = (editor, monaco) => {
    completionDisposableRef.current?.dispose();
    completionDisposableRef.current = registerSqlSchemaCompletion(monaco, () => contextRef.current);

    // Ctrl/Cmd + Enter => Run
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      actionsRef.current.onRun();
    });

    // Ctrl/Cmd + Shift + Enter => Submit
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => {
      actionsRef.current.onSubmit();
    });

    // Ctrl/Cmd + S => Save Draft
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      actionsRef.current.onSaveDraft();
    });
  };

  const handleFormat = () => {
    try {
      const formatted = formatSql(value, {
        language: dialect === "mysql" ? "mysql" : "postgresql",
        keywordCase: "upper",
        tabWidth: 2,
      });
      onChange(formatted);
    } catch {
      // Ignore formatting error on incomplete SQL
    }
  };

  return (
    <div className="flex h-full flex-col bg-[var(--bg-panel)]">
      {/* Editor Toolbar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-primary)]">SQL Editor</span>
          <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
            {dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSaveDraft}
            title="Save draft to continue later (Ctrl/Cmd + S)"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
              saveStatus === "saved"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "text-[var(--text-secondary)] hover:bg-slate-200/60 hover:text-[var(--text-primary)] dark:hover:bg-slate-700/60"
            }`}
          >
            {saveStatus === "saved" ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saveStatus === "saving" ? "Saving..." : saveStatus === "saved" ? "Draft Saved" : "Save Draft"}</span>
          </button>
          <button
            type="button"
            onClick={handleFormat}
            title="Format SQL"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-slate-200/60 hover:text-[var(--text-primary)] dark:hover:bg-slate-700/60"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Format</span>
          </button>
          <button
            type="button"
            onClick={onClear}
            title="Clear editor (blank)"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-slate-200/60 hover:text-[var(--text-primary)] dark:hover:bg-slate-700/60"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Monaco Editor */}
      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          defaultLanguage="sql"
          language="sql"
          theme={theme === "dark" ? "vs-dark" : "vs"}
          value={value}
          onChange={(v) => onChange(v ?? "")}
          onMount={handleMount}
          options={{
            minimap: { enabled: false },
            fontSize: 13.5,
            lineHeight: 22,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: "on",
            padding: { top: 10, bottom: 10 },
            suggestOnTriggerCharacters: true,
            quickSuggestions: { other: true, comments: false, strings: false },
            acceptSuggestionOnEnter: "off",
            acceptSuggestionOnCommitCharacter: false,
            renderLineHighlight: "line",
          }}
        />
      </div>
    </div>
  );
}
