import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowUp,
  ArrowDown,
  History,
  Plus,
  Trash2,
  X,
  Copy,
  Check,
} from "lucide-react";
import { app, client, request, useData, money } from "./api";

const root = "/api/v1/ai/conversations/";
type Thread = { id: number; title: string; updated_at: string };
type Message = {
  id: number;
  role: string;
  content: string;
  created_at: string;
};
const suggestions = [
  "Which bills are overdue?",
  "What is due this week?",
  "Summarise my spending",
];
const stamp = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
function Inline({ text }: { text: string }) {
  return text
    .split(/(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(\/bills\/\d+\/\))/g)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**"))
        return (
          <strong key={i}>
            <Inline text={part.slice(2, -2)} />
          </strong>
        );
      const bill = part.match(/^\[([^\]]+)\]\(\/bills\/(\d+)\/\)$/);
      if (bill)
        return (
          <Link key={i} to={"/bills/" + bill[2]}>
            {bill[1]}
          </Link>
        );
      return part.replace(/(\d[\d,]*(?:\.\d+)?) INR\b/g, (_, value) =>
        money(value.replaceAll(",", "")),
      );
    });
}

// Both historic numbered lists and the current assistant's linked bill rows.
function billLine(line: string) {
  const old = line
    .trim()
    .match(/^\d+\.\s+(.+?):\s*([\d,]+(?:\.\d+)?) INR remaining \(([^)]+)\)$/i);
  if (old) return { name: old[1], amount: old[2], due: old[3] };
  const item = line
    .trim()
    .match(
      /^- \*\*(\[.+?\]\(\/bills\/\d+\/\))\*\* \((.+?)\): \*\*([\d,.]+) INR\*\* \((.+)\)$/,
    );
  if (item)
    return { name: item[1], category: item[2], amount: item[3], due: item[4] };
}
function Answer({ text }: { text: string }) {
  const lines = text.split("\n");
  const results = [];
  let i = 0;
  while (i < lines.length) {
    const row = billLine(lines[i]);
    if (!row) {
      results.push(
        <div key={i}>
          <Inline text={lines[i]} />
        </div>,
      );
      i++;
      continue;
    }
    const rows = [row];
    i++;
    while (i < lines.length) {
      const next = billLine(lines[i]);
      if (!next) break;
      rows.push(next);
      i++;
    }
    results.push(
      <table key={"table" + i}>
        <thead>
          <tr>
            <th>Bill</th>
            <th>Due</th>
            <th>Remaining</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => (
            <tr key={index}>
              <td>
                <Inline text={r.name} />
                {"category" in r && <small>{r.category}</small>}
              </td>
              <td className={/overdue/i.test(r.due) ? "late" : ""}>{r.due}</td>
              <td>{money(r.amount.replaceAll(",", ""))}</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
  }
  return results;
}

export default function Assistant({ fresh = false }: { fresh?: boolean }) {
  const route = useParams();
  const id = fresh ? "new" : route.id;
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const list = useData<{ results: Thread[]; next: string | null }>(
    root + "?household=" + app.home + "&page=" + page,
  );
  const current =
    id === "new"
      ? undefined
      : id || (page === 1 ? list.data?.results[0]?.id : undefined);
  useEffect(() => {
    if (!id && current)
      navigate("/assistant/conversations/" + current, { replace: true });
  }, [current, id, navigate]);
  const url = current ? root + current + "/" : "";
  const history = useRef<HTMLDialogElement>(null);
  const remove = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const [sending, send] = useState("");
  const [error, fail] = useState("");
  const [copied, copy] = useState<number>();
  const key = "draft:" + app.uid + ":" + app.home + ":" + (current || "new");
  const [draft, setDraft] = useState("");
  const thread = useData<Thread & { messages: Message[] }>(
    url ? url + "?household=" + app.home : "",
  );
  const messages =
    thread.data?.messages.filter((m) =>
      ["USER", "ASSISTANT"].includes(m.role),
    ) || [];
  function edit(value: string) {
    setDraft(value);
    sessionStorage.setItem(key, value);
  }
  function bottom() {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }
  useEffect(() => {
    history.current?.close();
    setDraft(sessionStorage.getItem(key) || "");
    fail("");
    setAway(false);
    bottom();
  }, [key, id]);
  useEffect(() => {
    if (!away || sending) bottom();
  }, [messages.length, sending]);
  useEffect(() => {
    const el = area.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
  }, [draft]);
  async function submit() {
    const prompt = draft.trim();
    if (!prompt || sending) return;
    send(prompt);
    fail("");
    setAway(false);
    let target = current;
    try {
      if (!target) {
        const created = await request<Thread>(root, "POST", {
          household: app.home,
          title: prompt.slice(0, 60),
        });
        target = created.id;
      }
      await request(
        root + target + "/send_message/?household=" + app.home,
        "POST",
        { prompt },
      );
      edit("");
      await client.invalidateQueries();
      navigate("/assistant/conversations/" + target, { replace: true });
    } catch (e) {
      if (!current && target) {
        sessionStorage.setItem(
          "draft:" + app.uid + ":" + app.home + ":" + target,
          draft,
        );
        navigate("/assistant/conversations/" + target);
      }
      fail(String(e));
    } finally {
      send("");
      requestAnimationFrame(() => area.current?.focus());
    }
  }
  return (
    <section className="conversation">
      <div className="threadbar">
        <button
          title="Conversations"
          disabled={!!sending}
          onClick={() => history.current?.showModal()}
        >
          <History />
          <span>History</span>
        </button>
        <strong>{thread.data?.title || "New conversation"}</strong>
        <button
          disabled={!!sending}
          title="New conversation"
          onClick={() => navigate("/assistant/draft/")}
        >
          <Plus />
          <span>New chat</span>
        </button>
        {current && (
          <button
            disabled={!!sending}
            title="Delete conversation"
            onClick={() => remove.current?.showModal()}
          >
            <Trash2 />
          </button>
        )}
      </div>
      <dialog ref={history}>
        <div className="row">
          <h2>Conversations</h2>
          <button onClick={() => history.current?.close()}>
            <X />
          </button>
        </div>
        {list.data?.results.map((t) => (
          <Link
            key={t.id}
            className="line"
            onClick={() => history.current?.close()}
            to={"/assistant/conversations/" + t.id}
          >
            {t.title}
            <small>{stamp(t.updated_at)}</small>
          </Link>
        ))}
        <div className="row">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <button disabled={!list.data?.next} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      </dialog>
      <dialog ref={remove}>
        <h2>Delete this conversation?</h2>
        <p>All messages in this conversation will be removed.</p>
        <div className="row">
          <button onClick={() => remove.current?.close()}>Cancel</button>
          <button
            className="late"
            onClick={async () => {
              remove.current?.close();
              try {
                await request(url + "?household=" + app.home, "DELETE");
                sessionStorage.removeItem(key);
                navigate("/assistant/draft/");
                await client.invalidateQueries();
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            Delete
          </button>
        </div>
      </dialog>
      <div
        ref={log}
        className="messages"
        role="log"
        onScroll={(e) => {
          const t = e.currentTarget;
          setAway(t.scrollHeight - t.scrollTop - t.clientHeight > 80);
        }}
      >
        <div className="reading">
          {(list.error || thread.error)?.message}
          {list.isLoading || thread.isLoading
            ? "Loading conversation…"
            : !messages.length &&
              !sending && (
                <div className="welcome">
                  <h1>What would you like to check?</h1>
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        edit(s);
                        area.current?.focus();
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
          {messages.map((m) => (
            <article
              key={m.id}
              className={m.role === "USER" ? "question" : "answer"}
            >
              {m.role === "USER" ? (
                <p>{m.content}</p>
              ) : (
                <Answer text={m.content} />
              )}
              <small>
                {stamp(m.created_at)}{" "}
                {m.role === "ASSISTANT" && (
                  <button
                    title="Copy answer"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(m.content);
                        copy(m.id);
                      } catch {
                        fail("Select the text to copy this response.");
                      }
                    }}
                  >
                    {copied === m.id ? <Check /> : <Copy />}
                  </button>
                )}
              </small>
            </article>
          ))}
          {sending && (
            <>
              <article className="question">
                <p>{sending}</p>
              </article>
              <p>Checking your household records…</p>
            </>
          )}
        </div>
      </div>
      <div className="reading compose">
        {away && (
          <button className="jump" onClick={bottom}>
            <ArrowDown /> Latest
          </button>
        )}
        {error && <div role="alert">{error}</div>}
        <div className="inputbox">
          <textarea
            ref={area}
            rows={1}
            maxLength={2000}
            disabled={!!sending}
            value={draft}
            onChange={(e) => edit(e.target.value)}
            aria-label="Message"
            placeholder="Ask about your household bills…"
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <button
            className="primary"
            aria-label="Send message"
            disabled={
              !draft.trim() ||
              !!sending ||
              list.isLoading ||
              thread.isLoading ||
              !!thread.error
            }
            onClick={submit}
          >
            <ArrowUp />
          </button>
        </div>
        <small>
          Answers reflect records at the time of the reply.{" "}
          <Link to="/bills">Check bills</Link>
        </small>
      </div>
    </section>
  );
}
