"use client";

import { check, type Issue, type Lang } from "@tnpay/teif";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { readInvoiceFile, type FileProblem } from "./read-file";
import { isBlamed, summarize, type Summary } from "./summary";
import { WORDS } from "./words";

const SHOWN = 100;

export function Checker({
  clean,
  mistakes,
}: {
  clean: string;
  mistakes: string;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [source, setSource] = useState(mistakes);
  const [problem, setProblem] = useState<FileProblem>();
  const [summary, setSummary] = useState<Summary>();
  const picker = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const t = WORDS[lang];

  // Checking follows typing without blocking it.
  const settled = useDeferredValue(source);
  const issues = useMemo(() => check(settled, { lang }), [settled, lang]);
  useEffect(() => setSummary(summarize(settled)), [settled]);

  useEffect(() => {
    if (navigator.language.startsWith("fr")) setLang("fr");
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function show(text: string, fileProblem?: FileProblem) {
    setSource(text);
    setProblem(fileProblem);
  }
  async function open(file: File | undefined) {
    if (!file) return;
    const result = await readInvoiceFile(file);
    show(result.text, result.problem);
  }

  useEffect(() => {
    const hold = (event: DragEvent) => event.preventDefault();
    const drop = (event: DragEvent) => {
      event.preventDefault();
      void open(event.dataTransfer?.files[0]);
    };
    window.addEventListener("dragover", hold);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", hold);
      window.removeEventListener("drop", drop);
    };
  }, []);

  function goTo(line: number) {
    const area = editor.current;
    if (!area) return;
    // The browser counts line breaks as one character each, like area.value.
    const lines = area.value.split("\n");
    const start =
      lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
    area.focus();
    area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    const height = parseFloat(getComputedStyle(area).lineHeight);
    area.scrollTop = Math.max(0, (line - 4) * height);
    area.scrollLeft = 0;
  }

  return (
    <>
      <header className="top">
        <div className="wide">
          <nav>
            <span>
              tnpay <code>teif</code>
            </span>
            <a href="https://github.com/JalelDridi/tnpay/tree/main/packages/teif">
              {t.source}
            </a>
          </nav>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
          <main className="app">
            <div className="bar">
              <h2>{t.tool}</h2>
              <button className="main" onClick={() => picker.current?.click()}>
                {t.open}
              </button>
              <input
                ref={picker}
                id="file"
                type="file"
                accept=".xml,text/xml,application/xml"
                aria-label={t.open}
                hidden
                onChange={(event) => {
                  void open(event.target.files?.[0]);
                  event.target.value = ""; // So the same file can be opened again.
                }}
              />
              <button
                aria-pressed={source === mistakes}
                onClick={() => show(mistakes)}
              >
                {t.mistakes}
              </button>
              <button
                aria-pressed={source === clean}
                onClick={() => show(clean)}
              >
                {t.clean}
              </button>
              <button onClick={() => setLang(lang === "en" ? "fr" : "en")}>
                {t.other}
              </button>
            </div>
            {problem && (
              <p className="alert" role="alert">
                {t[problem]}
              </p>
            )}
            <div className="panes">
              <InvoiceView
                summary={summary}
                issues={issues}
                t={t}
                lang={lang}
              />
              <Answers issues={issues} t={t} goTo={goTo} />
            </div>
            <div className="file">
              <label htmlFor="xml">{t.file}</label>
              <p id="hint">{t.fileHint}</p>
              <textarea
                ref={editor}
                id="xml"
                aria-describedby="hint"
                spellCheck={false}
                autoComplete="off"
                value={source}
                onChange={(event) => show(event.target.value)}
              />
            </div>
          </main>
        </div>
      </header>
      <footer className="wide">
        <div>
          <h2>{t.developers}</h2>
          <p>{t.developersMore}</p>
          <pre>{`import { check } from "@tnpay/teif";

const issues = check(xml, { lang: "${lang}" });`}</pre>
        </div>
        <p className="note">{t.note}</p>
      </footer>
    </>
  );
}

type Words = (typeof WORDS)[Lang];

function InvoiceView({
  summary,
  issues,
  t,
  lang,
}: {
  summary: Summary | undefined;
  issues: Issue[];
  t: Words;
  lang: Lang;
}) {
  return (
    <section aria-label={t.invoice}>
      <h3>
        {t.invoice} {summary?.number}
      </h3>
      {summary ? (
        <dl>
          {summary.rows.map((row, i) => (
            <div
              key={i}
              className={`${row.field} ${isBlamed(row, issues) ? "bad" : ""}`}
            >
              <dt>
                {t.fields[row.field]}
                {row.rate && ` ${row.rate}${lang === "fr" ? " %" : "%"}`}
              </dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{t.unread}</p>
      )}
    </section>
  );
}

function Answers({
  issues,
  t,
  goTo,
}: {
  issues: Issue[];
  t: Words;
  goTo: (line: number) => void;
}) {
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  const title = [
    errors > 0 && t.errors(errors),
    warnings > 0 && t.warnings(warnings),
  ]
    .filter(Boolean)
    .join(t.and);
  return (
    <section>
      <h3 role="status">{title || t.none}</h3>
      {issues.length === 0 && <p>{t.noneMore}</p>}
      <ol>
        {issues.slice(0, SHOWN).map((issue, i) => (
          <li key={i} className={issue.severity}>
            <p className="kind">
              {t[issue.severity]}
              {issue.line !== undefined && (
                <button onClick={() => goTo(issue.line!)}>
                  {t.line} {issue.line}
                </button>
              )}
            </p>
            <strong>{issue.message}</strong>
            <p>{issue.fix}</p>
          </li>
        ))}
      </ol>
      {issues.length > SHOWN && <p>{t.more(issues.length - SHOWN)}</p>}
    </section>
  );
}
