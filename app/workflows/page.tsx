"use client";
import { Fragment, useEffect, useState } from "react";

type W = {
  id: string; name: string; cwd: string; prompt: string; everyMinutes: number; enabled: boolean;
  lastRun?: string; lastStatus?: string; lastOutput?: string;
};
const blank = { name: "", cwd: "", prompt: "", everyMinutes: 60, enabled: true };
const post = (body: object) =>
  fetch("/api/workflows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export default function Workflows() {
  const [list, setList] = useState<W[]>([]);
  const [form, setForm] = useState<Partial<W>>(blank);
  const [open, setOpen] = useState<string | null>(null);
  const load = () => fetch("/api/workflows").then((r) => r.json()).then(setList);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);
  const save = async () => {
    await post(form);
    setForm(blank);
    load();
  };
  const field = "w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm";
  return (
    <main className="mx-auto max-w-4xl p-6 text-neutral-200">
      <h1 className="mb-4 text-xl font-semibold">Workflows</h1>
      <div className="mb-6 grid gap-2 rounded border border-neutral-800 p-4">
        <div className="grid grid-cols-3 gap-2">
          <input className={field} placeholder="name" value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={field} placeholder="folder" value={form.cwd ?? ""} onChange={(e) => setForm({ ...form, cwd: e.target.value })} />
          <input className={field} type="number" min={1} placeholder="every N minutes" value={form.everyMinutes ?? 60}
            onChange={(e) => setForm({ ...form, everyMinutes: Number(e.target.value) })} />
        </div>
        <textarea className={field} rows={4} placeholder="prompt for axon" value={form.prompt ?? ""}
          onChange={(e) => setForm({ ...form, prompt: e.target.value })} />
        <div className="flex gap-2">
          <button className="rounded bg-neutral-100 px-3 py-1 text-sm text-black" onClick={save}>{form.id ? "Save" : "Add"}</button>
          {form.id && <button className="text-sm text-neutral-400" onClick={() => setForm(blank)}>Cancel</button>}
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-neutral-500">
          <tr><th>Name</th><th>Every</th><th>Last run</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {list.map((w) => (
            <Fragment key={w.id}>
              <tr className="border-t border-neutral-800">
                <td className="py-2">
                  <button className="text-left hover:underline" onClick={() => setOpen(open === w.id ? null : w.id)}>{w.name}</button>
                  <div className="text-xs text-neutral-500">{w.cwd}</div>
                </td>
                <td>{w.everyMinutes} min</td>
                <td>{w.lastRun ? new Date(w.lastRun).toLocaleString() : "never"}</td>
                <td>{w.enabled ? w.lastStatus ?? "waiting" : "paused"}</td>
                <td className="space-x-2 text-right">
                  <button onClick={() => post({ action: "run", id: w.id }).then(load)}>Run</button>
                  <button onClick={() => post({ ...w, enabled: !w.enabled }).then(load)}>{w.enabled ? "Pause" : "Resume"}</button>
                  <button onClick={() => setForm(w)}>Edit</button>
                  <button className="text-red-400" onClick={() => confirm(`Delete ${w.name}?`) && post({ action: "delete", id: w.id }).then(load)}>Delete</button>
                </td>
              </tr>
              {open === w.id && (
                <tr>
                  <td colSpan={5}>
                    <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded bg-neutral-950 p-3 text-xs">{w.lastOutput || "(no output yet)"}</pre>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </main>
  );
}
