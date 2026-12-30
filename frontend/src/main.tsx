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
  PanelLeft,
  Compass,
  LayoutGrid,
  ReceiptText,
  CalendarDays,
  ChartNoAxesCombined,
  MessagesSquare,
  Users,
  Files,
  History,
  Settings,
  Bell,
  Search,
  Moon,
  Sun,
  LogOut,
  ChevronsUpDown,
  Menu,
  X,
  Plus,
  Repeat2,
} from "lucide-react";
import { app, client } from "./api";
import { Overview, Bills, Detail } from "./Bills";
import Assistant from "./Assistant";
import Upload from "./Upload";
import "@fontsource-variable/geist/index.css";
import "./style.css";

import { Auth, auth, screen, Notices } from "./shared";
import { Members, SettingsPage } from "./Household";
import { Activity, Notifications, Library, SearchPage } from "./Records";
import { Editor, ScheduleDetail, Schedules } from "./Schedules";
import { Analytics } from "./Insights";
import { Planner } from "./Planner";
import "./pages.css";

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
const destinations = [
  ["Overview", "/dashboard", LayoutGrid],
  ["Bills", "/bills", ReceiptText],
  ["Planner", "/plan/", CalendarDays],
  ["Insights", "/insights/", ChartNoAxesCombined],
  ["AI Assistant", "/assistant", MessagesSquare],
  ["Recurring", "/recurring/", Repeat2],
  ["Members", "/household/", Users],
  ["Documents", "/library/", Files],
  ["Activity", "/audit/", History],
  ["Settings", "/settings/", Settings],
] as const;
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
  const { pathname } = useLocation();
  const [section, Page] = pages[screen] || ["Overview", Overview];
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
  function sidebar(mobile = false) {
    return (
      <aside>
        <div className="brand">
          <Link
            className="logo"
            aria-label="HomePilot home"
            to="/dashboard/"
            onClick={() => menu.current?.close()}
          >
            <Compass size={25} />
            <b>HomePilot</b>
          </Link>
          <button
            title={mobile ? "Close navigation" : "Toggle sidebar"}
            onClick={() => {
              if (mobile) return menu.current?.close();
              localStorage.compact = String(!collapsed);
              collapse(!collapsed);
            }}
          >
            {mobile ? <X /> : <PanelLeft />}
          </button>
        </div>
        <label className="home">
          <span>{app.homes.find((h) => h.id === app.home)?.name}</span>
          <ChevronsUpDown />
          <select
            aria-label="Switch household"
            value={app.home}
            onChange={(e) =>
              location.assign("/dashboard/?household=" + e.target.value)
            }
          >
            {app.homes.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
        <nav>
          {destinations.map(([label, path, Icon]) => {
            const content = (
              <>
                <Icon />
                <span>{label}</span>
              </>
            );
            return path.endsWith("/") ? (
              <a
                key={path}
                href={path}
                title={label}
                className={title === label ? "active" : ""}
              >
                {content}
              </a>
            ) : (
              <NavLink
                key={path}
                title={label}
                to={path}
                end={path === "/dashboard"}
              >
                {content}
              </NavLink>
            );
          })}
        </nav>
        <div className="profile">
          <i>{app.user[0]}</i>
          <span>{app.user}</span>
          <form action="/logout/" method="post">
            <input type="hidden" name="csrfmiddlewaretoken" value={app.csrf} />
            <button title="Sign out">
              <LogOut />
            </button>
          </form>
        </div>
      </aside>
    );
  }
  if (auth) return <Auth dark={dark} />;
  if (!app.home && screen !== "workspace")
    return (
      <div className="shell auth">
        <main>
          <a href="/settings/">Set up your household →</a>
        </main>
      </div>
    );
  if (!app.home)
    return (
      <div className={"shell auth " + (dark ? "dark" : "")}>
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
      {sidebar()}
      <dialog ref={menu} className="menu">
        {sidebar(true)}
      </dialog>
      <div className="workspace">
        <header className={searching ? "searching" : ""}>
          <button
            className="mobile"
            aria-label="Open menu"
            onClick={() => menu.current?.showModal()}
          >
            <Menu />
          </button>
          <strong>{title}</strong>
          <form
            className="lookup"
            role="search"
            action="/search/"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget))
                setSearching(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                search.current?.blur();
                setSearching(false);
              }
            }}
          >
            <button aria-label="Submit search">
              <Search />
            </button>
            <input
              ref={search}
              name="q"
              type="search"
              aria-label="Search household"
              placeholder="Search bills, files and more"
              onFocus={() => setSearching(true)}
            />
            {searching ? (
              <button
                type="button"
                aria-label="Close search"
                onClick={() => {
                  setSearching(false);
                  search.current?.blur();
                }}
              >
                <X />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </form>
          <div className="actions">
            <button
              className="mobile"
              aria-label="Search"
              onClick={focusSearch}
            >
              <Search />
            </button>
            <button
              title="Change theme"
              onClick={() => {
                localStorage.appearance = dark ? "light" : "dark";
                theme(!dark);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <a title="Notifications" href="/notifications/">
              <Bell />
            </a>
            {!chat && pathname != "/bills/upload/" && (
              <Link className="primary" to="/bills/upload/">
                <Plus /> Add bill
              </Link>
            )}
          </div>
        </header>
        {pathname === initialPath && <Notices />}
        <main>
          <Routes>
            <Route path="/dashboard" element={<Overview />} />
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
          <footer>
            <NavLink to="/dashboard/">
              <LayoutGrid />
              Home
            </NavLink>
            <NavLink to="/bills/">
              <ReceiptText />
              Bills
            </NavLink>
            <Link to="/bills/upload/" aria-label="Add bill">
              <Plus />
            </Link>
            <NavLink to="/assistant/">
              <MessagesSquare />
              Assistant
            </NavLink>
            <button onClick={() => menu.current?.showModal()}>
              <Menu />
              More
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
