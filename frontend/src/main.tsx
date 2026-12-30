import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Route,
  Routes,
  useLocation,
  Link,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  LayoutGrid,
  ReceiptText,
  MessagesSquare,
  Menu,
  Plus,
} from "lucide-react";
import { app, client } from "./api";
import { Bills, Detail } from "./Bills";
import Assistant from "./Assistant";
import Upload from "./Upload";
import "@fontsource-variable/geist/index.css";
import "./style.css";
import "./pages.css";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/overview.css";
import "./styles/phase2.css";

import { Auth, auth, screen, Notices } from "./shared";
import { Members, SettingsPage } from "./Household";
import { Activity, Notifications, Library, SearchPage } from "./Records";
import { Editor, ScheduleDetail, Schedules } from "./Schedules";
import { Analytics } from "./Insights";
import { Planner } from "./Planner";
import { AppSidebar } from "./components/shell/AppSidebar";
import { AppHeader } from "./components/shell/AppHeader";
import { OverviewPage } from "./components/overview/OverviewPage";

const pages: Record<string, [string, () => React.ReactNode]> = {
  workspace: ["Settings", SettingsPage],
  household: ["Members", Members],
  "audit-log": ["Activity", Activity],
  library: ["Documents", Library],
  search: ["Search", SearchPage],
  "notifications-inbox": ["Notifications", Notifications],
  "notification-preferences": ["Notifications", Notifications],
  "notification-deliveries": ["Notifications", Notifications],
  "recurring-list": ["Recurring", Schedules],
  "recurring-detail": ["Recurring", ScheduleDetail],
  "recurring-create": ["Recurring", Editor],
  "recurring-edit": ["Recurring", Editor],
  "bill-edit": ["Bills", Editor],
  plan: ["Planner", Planner],
  "spending-insights": ["Insights", Analytics],
  reports: ["Insights", Analytics],
};

function Shell() {
  const [collapsed, collapse] = useState(
    localStorage.getItem("compact") === "true",
  );
  const [dark, theme] = useState(() =>
    localStorage.getItem("appearance")
      ? localStorage.appearance === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const menu = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);

  function focusSearch() {
    menu.current?.close();
    flushSync(() => setSearching(true));
    search.current?.focus();
    search.current?.select();
  }

  function toggleCollapse() {
    localStorage.compact = String(!collapsed);
    collapse(!collapsed);
  }

  function toggleTheme() {
    const next = !dark;
    localStorage.appearance = next ? "dark" : "light";
    theme(next);
  }

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const { pathname } = useLocation();
  const [section, Page] = pages[screen] || ["Overview", OverviewPage];
  const title = auth
    ? screen === "login"
      ? "Sign in"
      : screen === "register"
        ? "Create account"
        : "Password recovery"
    : pathname.startsWith("/assistant")
      ? "AI Assistant"
      : pathname.startsWith("/bills")
        ? "Bills"
        : pathname.startsWith("/dashboard")
          ? "Overview"
          : section;
  const chat = pathname.startsWith("/assistant");

  useEffect(() => {
    menu.current?.close();
    setSearching(false);
    document.querySelector("main")?.scrollTo(0, 0);
    document.title = title + " · HomePilot";
  }, [pathname, title]);

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        focusSearch();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  if (auth) return <Auth dark={dark} />;
  if (!app.home && screen !== "workspace")
    return (
      <div className={`shell auth${dark ? " dark" : ""}`}>
        <main>
          <a href="/settings/">Set up your household →</a>
        </main>
      </div>
    );
  if (!app.home)
    return (
      <div className={`shell auth${dark ? " dark" : ""}`}>
        <main>
          <div className="page secondary">
            <Notices />
            <SettingsPage />
            <form method="post" action="/logout/">
              <input
                type="hidden"
                name="csrfmiddlewaretoken"
                value={app.csrf}
              />
              <button>Sign out</button>
            </form>
          </div>
        </main>
      </div>
    );

  return (
    <div
      className={
        "shell " +
        (collapsed ? "compact " : "") +
        (dark ? "dark " : "") +
        (chat ? "chat" : "")
      }
    >
      <AppSidebar
        title={title}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
      />

      <dialog ref={menu} className="menu" aria-label="Navigation menu">
        <AppSidebar
          title={title}
          collapsed={false}
          mobile
          onToggleCollapse={toggleCollapse}
          onCloseMobile={() => menu.current?.close()}
        />
      </dialog>

      <div className="workspace">
        <AppHeader
          title={title}
          dark={dark}
          chat={chat}
          pathname={pathname}
          searching={searching}
          searchRef={search}
          onOpenMenu={() => menu.current?.showModal()}
          onFocusSearch={focusSearch}
          onSetSearching={setSearching}
          onToggleTheme={toggleTheme}
        />

        {pathname === initialPath && <Notices />}

        <main>
          <Routes>
            <Route path="/dashboard" element={<OverviewPage />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/bills/:id" element={<Detail />} />
            <Route path="/bills/upload/" element={<Upload />} />
            <Route
              path="/assistant/conversations/:id"
              element={<Assistant />}
            />
            <Route path="/assistant" element={<Assistant />} />
            <Route path="/assistant/draft" element={<Assistant fresh />} />
            <Route
              path="*"
              element={
                <div className="page secondary">
                  <Page />
                </div>
              }
            />
          </Routes>
        </main>

        {!chat && (
          <footer className="hp-bottom-nav" aria-label="Quick navigation">
            <NavLink
              className={({ isActive }) =>
                `hp-bottom-item${isActive ? " active" : ""}`
              }
              to="/dashboard/"
            >
              <LayoutGrid aria-hidden="true" />
              <span>Home</span>
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `hp-bottom-item${isActive ? " active" : ""}`
              }
              to="/bills/"
            >
              <ReceiptText aria-hidden="true" />
              <span>Bills</span>
            </NavLink>
            <Link
              className="hp-bottom-add"
              to="/bills/upload/"
              aria-label="Add bill"
            >
              <Plus aria-hidden="true" />
            </Link>
            <NavLink
              className={({ isActive }) =>
                `hp-bottom-item${isActive ? " active" : ""}`
              }
              to="/assistant/"
            >
              <MessagesSquare aria-hidden="true" />
              <span>Assistant</span>
            </NavLink>
            <button
              type="button"
              className="hp-bottom-item"
              onClick={() => menu.current?.showModal()}
            >
              <Menu aria-hidden="true" />
              <span>More</span>
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}

// Preserve bookmarks from the initial preview.
if (location.pathname.startsWith("/preview/")) {
  let path = location.pathname
    .slice("/preview".length)
    .replace(/^\/assistant\/(\d+)/, "/assistant/conversations/$1")
    .replace("/bills/add", "/bills/upload")
    .replace("/assistant/new", "/assistant/draft");
  if (path === "/") path = "/dashboard/";
  history.replaceState(null, "", path + location.search + location.hash);
}
const initialPath = location.pathname;
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  </QueryClientProvider>,
);
