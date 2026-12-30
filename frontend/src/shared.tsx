import { type ReactNode, useState } from "react";
import { app } from "./api";
import { Compass } from "lucide-react";
export const {
  screen = "",
  data = {},
  notices = [],
} = JSON.parse(document.getElementById("workspace")!.textContent!) as {
  screen?: string;
  data?: unknown;
  notices?: string[];
};
export const params = new URLSearchParams(location.search);
export const home = app.homes.find((h) => h.id === app.home)?.name;
export const stamp = (s: string) =>
  s
    ? new Date(s).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
export function Hidden({
  values,
}: {
  values: Record<string, string | number>;
}) {
  return Object.entries(values).map(([k, v]) => (
    <input key={k} type="hidden" name={k} value={v} />
  ));
}
export function Post({
  children,
  url,
  values = {},
  confirm,
  files = false,
  style = "flow",
}: {
  children: ReactNode;
  url?: string;
  values?: Record<string, string | number>;
  confirm?: string;
  files?: boolean;
  style?: string;
}) {
  return (
    <form
      method="post"
      action={url}
      className={style}
      encType={files ? "multipart/form-data" : undefined}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <Hidden
        values={{
          csrfmiddlewaretoken: app.csrf,
          ...(app.home ? { home_id: app.home } : {}),
          ...values,
        }}
      />
      {children}
    </form>
  );
}
export function Options({ items }: { items: string[][] }) {
  return items.map(([v, l]) => (
    <option key={v} value={v}>
      {l}
    </option>
  ));
}
export function People() {
  return app.members.map((m) => (
    <option key={m.id} value={m.id}>
      {m.name}
    </option>
  ));
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export type Page = { page: number; pages: number; count: number };
export function Pager({ page, pages, count }: Page) {
  const href = (n: number) => {
    const q = new URLSearchParams(location.search);
    q.set("page", String(n));
    return "?" + q;
  };
  return pages > 1 ? (
    <div className="row">
      {page > 1 ? <a href={href(page - 1)}>← Previous</a> : <span />}
      <small>
        {page} of {pages} · {count} records
      </small>
      {page < pages ? <a href={href(page + 1)}>Next →</a> : <span />}
    </div>
  ) : null;
}
export function Notices() {
  const [shown, show] = useState(true);
  return shown && notices.length ? (
    <div className="notice" role="status">
      <div>
        {notices.map((n, i) => (
          <p key={i}>{n}</p>
        ))}
      </div>
      <button onClick={() => show(false)} aria-label="Dismiss">
        ×
      </button>
    </div>
  ) : null;
}
export const auth =
  screen === "login" || screen === "register" || screen.startsWith("reset");
export function Auth({ dark }: { dark: boolean }) {
  const { valid, errors } = data as { valid?: boolean; errors?: string[][] };
  const login = screen === "login",
    register = screen === "register";
  const [visible, reveal] = useState(false);
  const password = visible ? "text" : "password";
  const title = login
    ? "Welcome back"
    : register
      ? "Create your account"
      : screen === "reset-complete"
        ? "Password updated"
        : screen === "reset-sent"
          ? "Check your email"
          : screen === "reset-confirm"
            ? "Choose a new password"
            : "Reset password";
  return (
    <div className={"shell auth " + (dark ? "dark" : "")}>
      <main>
        <section>
          <a className="brand" href="/dashboard/" aria-label="HomePilot home">
            <Compass />
            <b>HomePilot</b>
          </a>
          <h1>{title}</h1>
          <Notices />
          {errors?.flat().map((e, i) => (
            <p key={i} role="alert">
              {e}
            </p>
          ))}
          {screen === "reset-sent" ? (
            <p>If your address is registered, you’ll receive a reset link.</p>
          ) : screen === "reset-complete" ? (
            <p>You can sign in with your new password.</p>
          ) : valid === false ? (
            <p>
              This link has expired. <a href="/reset/">Request another</a>
            </p>
          ) : (
            <Post style="stack">
              {login && (
                <label>
                  Username or email
                  <input
                    name="username_or_email"
                    autoComplete="username"
                    required
                  />
                </label>
              )}
              {register && (
                <label>
                  Username
                  <input name="username" autoComplete="username" required />
                  <small>
                    Household owners can invite you by username or email.
                  </small>
                </label>
              )}
              {(register || screen === "reset") && (
                <label>
                  Email address
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                  />
                </label>
              )}
              {screen !== "reset" && (
                <>
                  <label>
                    Password
                    <input
                      type={password}
                      name={login || register ? "password" : "new_password1"}
                      autoComplete={login ? "current-password" : "new-password"}
                      required
                    />
                  </label>
                  {!login && (
                    <label>
                      Confirm password
                      <input
                        type={password}
                        name={register ? "password_confirm" : "new_password2"}
                        autoComplete="new-password"
                        required
                      />
                    </label>
                  )}
                  <div className="row">
                    <label>
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => reveal(e.target.checked)}
                      />
                      Show password
                    </label>
                    {login && <a href="/reset/">Forgot password?</a>}
                  </div>
                </>
              )}
              <button className="primary">
                {login
                  ? "Sign in"
                  : register
                    ? "Create account"
                    : screen === "reset"
                      ? "Send reset link"
                      : "Save password"}
              </button>
            </Post>
          )}
          <a href={login ? "/register/" : "/login/"}>
            {login ? "Create an account" : "Back to sign in"} →
          </a>
        </section>
      </main>
    </div>
  );
}
