"use client";

import { useRef, useState, type FormEvent } from "react";
import { retryMessage, SampleApiError, sampleRecords, type SampleAccount, type SampleRecord } from "../lib/api";
import { formatDate, formatUsd } from "../lib/format";

export function SampleForm() {
  const [account, setAccount] = useState<SampleAccount>("a");
  const [records, setRecords] = useState<SampleRecord[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError("");
    setRecords([]);
    try {
      setRecords(await sampleRecords(account));
    } catch (problem) {
      setError(problem instanceof SampleApiError ? problem.message : retryMessage);
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} aria-busy={pending}>
        <label htmlFor="sample-account">Sample account</label>
        <select id="sample-account" value={account} disabled={pending} onChange={(event) => {
          setAccount(event.target.value === "b" ? "b" : "a");
          setError("");
          setRecords([]);
        }}>
          <option value="a">Account A</option>
          <option value="b">Account B</option>
        </select>
        <button type="submit" className="button primary" disabled={pending}>
          {pending ? "Opening sample records…" : error ? "Retry" : "Open sample records"}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
      <ul aria-live="polite">
        {records.map((record) => (
          <li key={record.id}>
            <strong>{record.label}</strong>{" "}
            <span className="amount">{formatUsd(record.amount_cents)}</span>{" "}
            <time dateTime={record.created_at}>{formatDate(record.created_at)}</time>
          </li>
        ))}
      </ul>
    </>
  );
}
