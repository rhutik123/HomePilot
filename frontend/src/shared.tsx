import { type ReactNode, useState } from "react";
import { app } from "./api";
import { BrandMark } from "./components/ui/BrandMark";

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
  return (
    <div className="hp-empty" style={{ padding: "24px 12px" }}>
      <p>{children}</p>
    </div>
  );
}

export type Page = { page: number; pages: number; count: number };

export function Pager({ page, pages, count }: Page) {
  const href = (n: number) => {
    const q = new URLSearchParams(location.search);
    q.set("page", String(n));
    return "?" + q;
  };
  return pages > 1 ? (
    <div className="row" style={{ marginTop: 18 }}>
      {page > 1 ? (
        <a className="hp-btn hp-btn-sm" href={href(page - 1)}>
          ← Previous
        </a>
      ) : (
        <span />
      )}
      <small>
        {page} of {pages} · {count} records
      </small>
      {page < pages ? (
        <a className="hp-btn hp-btn-sm" href={href(page + 1)}>
          Next →
        </a>
      ) : (
        <span />
      )}
    </div>
  ) : null;
}

export function Notices() {
  const [shown, show] = useState(true);
  return shown && notices.length ? (
    <div className="notice" role="status">
      <div>
        {notices.map((n, i) => (
          <p key={i} style={{ margin: 0 }}>
            {n}
          </p>
        ))}
      </div>
      <button
        type="button"
        className="hp-icon-btn"
        onClick={() => show(false)}
        aria-label="Dismiss"
      >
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

  const subtitle = login
    ? "Sign in to manage your household bills and payments."
    : register
      ? "Start organizing bills, budgets and schedules together."
      : screen === "reset"
        ? "Enter your account email and we will send a recovery link."
        : "";

  return (
    <div className={"shell auth " + (dark ? "dark" : "")}>
      <div className="hp-auth-split">
        <div className="hp-auth-panel">
          <div className="hp-auth-form-wrap">
            <a
              className="hp-logo"
              href="/dashboard/"
              aria-label="HomePilot home"
              style={{ alignSelf: "flex-start", paddingLeft: 0 }}
            >
              <span className="hp-logo-mark">
                <BrandMark size={26} />
              </span>
              <span className="hp-logo-text" style={{ fontSize: 18 }}>
                HomePilot
              </span>
            </a>

            <div>
              <h1 className="hp-auth-title">{title}</h1>
              {subtitle && <p className="hp-auth-sub">{subtitle}</p>}
            </div>

            <Notices />

            {errors?.flat().map((e, i) => (
              <div key={i} className="hp-alert-box" role="alert">
                {e}
              </div>
            ))}

            {screen === "reset-sent" ? (
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
                If your address is registered, you’ll receive a reset link.
              </p>
            ) : screen === "reset-complete" ? (
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
                You can sign in with your new password.
              </p>
            ) : valid === false ? (
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14 }}>
                This link has expired.{" "}
                <a href="/reset/" style={{ color: "var(--accent)" }}>
                  Request another
                </a>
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
                        autoComplete={
                          login ? "current-password" : "new-password"
                        }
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
                    <div
                      className="row"
                      style={{ fontSize: 13, margin: "2px 0 18px" }}
                    >
                      <label
                        style={{
                          margin: 0,
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={visible}
                          onChange={(e) => reveal(e.target.checked)}
                        />
                        Show password
                      </label>
                      {login && (
                        <a
                          href="/reset/"
                          style={{ color: "var(--accent)" }}
                        >
                          Forgot password?
                        </a>
                      )}
                    </div>
                  </>
                )}
                <button
                  className="hp-btn hp-btn-accent"
                  style={{ width: "100%", height: 42, fontSize: 14 }}
                >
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

            <a
              href={login ? "/register/" : "/login/"}
              style={{
                fontSize: 13.5,
                color: "var(--accent)",
                fontWeight: 520,
              }}
            >
              {login ? "Create an account" : "Back to sign in"} →
            </a>
          </div>
        </div>

        <aside className="hp-auth-visual" aria-hidden="true">
          <div className="hp-auth-visual-inner">
            <div className="hp-auth-preview-card">
              <p
                style={{
                  margin: "0 0 4px",
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: "var(--text-muted)",
                }}
              >
                Household overview
              </p>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 600,
                  letterSpacing: "-0.035em",
                  color: "var(--text-primary)",
                  fontVariantNumeric: "tabular-nums",
                  marginBottom: 14,
                }}
              >
                Clarity for every bill
              </div>
              <div
                className="hp-ov-segment-track"
                style={{ height: 8, marginBottom: 16 }}
              >
                <div
                  className="hp-ov-segment hp-ov-segment-overdue"
                  style={{ width: "32%", cursor: "default" }}
                />
                <div
                  className="hp-ov-segment hp-ov-segment-upcoming"
                  style={{ width: "68%", cursor: "default" }}
                />
              </div>
              <div className="hp-auth-preview-row">
                <span>Bills & document extraction</span>
                <strong style={{ color: "var(--accent)" }}>Automated</strong>
              </div>
              <div className="hp-auth-preview-row">
                <span>Splits & reimbursements</span>
                <strong>Household-ready</strong>
              </div>
              <div className="hp-auth-preview-row">
                <span>Calendar & category budgets</span>
                <strong>Always synced</strong>
              </div>
            </div>
            <p className="hp-auth-caption">
              Illustrative feature preview. Sign in to access your private household records.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
