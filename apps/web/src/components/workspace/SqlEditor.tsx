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
    monaco.editor.defineTheme("night-workbench-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "7DD3FC", fontStyle: "bold" },
        { token: "keyword.sql", foreground: "7DD3FC", fontStyle: "bold" },
        { token: "predefined.sql", foreground: "34D399" },
        { token: "string.sql", foreground: "FBBF24" },
        { token: "number", foreground: "F472B6" },
        { token: "comment", foreground: "6B7C93", fontStyle: "italic" },
        { token: "operator.sql", foreground: "A9B6C9" },
      ],
      colors: {
        "editor.background": "#0F141C",
        "editor.foreground": "#ECF1F8",
        "editor.lineHighlightBackground": "#161E2B",
        "editorLineNumber.foreground": "#5C6C84",
        "editorLineNumber.activeForeground": "#A9B6C9",
        "editor.selectionBackground": "#1E3A5F",
        "editorCursor.foreground": "#38BDF8",
        "editorGutter.background": "#0F141C",
        "editorWidget.background": "#141A23",
        "editorWidget.border": "#283244",
      },
    });

    monaco.editor.defineTheme("night-workbench-light", {
      base: "vs",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "0369A1", fontStyle: "bold" },
        { token: "keyword.sql", foreground: "0369A1", fontStyle: "bold" },
        { token: "predefined.sql", foreground: "15803D" },
        { token: "string.sql", foreground: "B45309" },
        { token: "comment", foreground: "64748B", fontStyle: "italic" },
      ],
      colors: {
        "editor.background": "#FBFCFE",
        "editor.foreground": "#111827",
        "editor.lineHighlightBackground": "#F1F5F9",
        "editorLineNumber.foreground": "#64748B",
        "editorLineNumber.activeForeground": "#111827",
        "editorCursor.foreground": "#0369A1",
        "editorGutter.background": "#FBFCFE",
      },
    });

    monaco.editor.setTheme(theme === "dark" ? "night-workbench-dark" : "night-workbench-light");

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
    <div className="flex h-full flex-col bg-[var(--bg-editor)]">
      {/* Editor Toolbar */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-[var(--text-muted)]">
          <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
            query.{dialect === "mysql" ? "mysql" : "pg"}.sql
          </span>
          <span className="hidden text-[11px] text-[var(--text-muted)] xl:inline">
            · Tab accepts suggestion
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onSaveDraft}
            title="Save draft to continue later (Ctrl/Cmd + S)"
            className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
              saveStatus === "saved"
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            {saveStatus === "saved" ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : "Save"}</span>
          </button>
          <button
            type="button"
            onClick={handleFormat}
            title="Format SQL"
            className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Format</span>
          </button>
          <button
            type="button"
            onClick={onClear}
            title="Clear editor (blank)"
            className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Monaco Editor */}
      <div className="min-h-0 flex-1 bg-[var(--bg-editor)]">
        <Editor
          height="100%"
          defaultLanguage="sql"
          language="sql"
          theme={theme === "dark" ? "night-workbench-dark" : "night-workbench-light"}
          value={value}
          onChange={(v) => onChange(v ?? "")}
          onMount={handleMount}
          options={{
            minimap: { enabled: false },
            fontSize: 13.5,
            lineHeight: 22,
            fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: "on",
            padding: { top: 12, bottom: 12 },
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
