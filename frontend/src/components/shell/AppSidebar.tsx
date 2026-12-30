import { Link, NavLink } from "react-router-dom";
import {
  CalendarDays,
  ChartNoAxesCombined,
  ChevronsUpDown,
  Files,
  History,
  LayoutGrid,
  LogOut,
  MessagesSquare,
  PanelLeft,
  ReceiptText,
  Repeat2,
  Settings,
  Users,
  X,
} from "lucide-react";
import { app } from "../../api";
import { BrandMark } from "../ui/BrandMark";

const primaryNav = [
  ["Overview", "/dashboard", LayoutGrid],
  ["Bills", "/bills", ReceiptText],
  ["Planner", "/plan/", CalendarDays],
  ["Insights", "/insights/", ChartNoAxesCombined],
  ["AI Assistant", "/assistant", MessagesSquare],
] as const;

const secondaryNav = [
  ["Recurring", "/recurring/", Repeat2],
  ["Members", "/household/", Users],
  ["Documents", "/library/", Files],
  ["Activity", "/audit/", History],
] as const;

type Props = {
  title: string;
  collapsed: boolean;
  mobile?: boolean;
  onToggleCollapse: () => void;
  onCloseMobile?: () => void;
};

export function AppSidebar({
  title,
  collapsed,
  mobile = false,
  onToggleCollapse,
  onCloseMobile,
}: Props) {
  const activeHome = app.homes.find((h) => h.id === app.home);
  const homeInitial = activeHome?.name?.trim()?.charAt(0)?.toUpperCase() || "H";
  const userInitial = app.user?.trim()?.charAt(0)?.toUpperCase() || "U";

  function renderNavLink([label, path, Icon]: readonly [
    string,
    string,
    typeof LayoutGrid,
  ]) {
    const content = (
      <>
        <Icon aria-hidden="true" />
        <span className="hp-nav-label">{label}</span>
      </>
    );

    if (path.endsWith("/")) {
      return (
        <a
          key={path}
          href={path}
          title={collapsed && !mobile ? label : undefined}
          aria-label={label}
          className={`hp-nav-item${title === label ? " active" : ""}`}
        >
          {content}
        </a>
      );
    }

    return (
      <NavLink
        key={path}
        to={path}
        end={path === "/dashboard"}
        title={collapsed && !mobile ? label : undefined}
        aria-label={label}
        onClick={mobile ? onCloseMobile : undefined}
        className={({ isActive }) =>
          `hp-nav-item${isActive ? " active" : ""}`
        }
      >
        {content}
      </NavLink>
    );
  }

  return (
    <aside className="hp-sidebar" aria-label="Primary navigation">
      <div className="hp-brand-row">
        <Link
          className="hp-logo"
          to="/dashboard/"
          aria-label="HomePilot home"
          onClick={mobile ? onCloseMobile : undefined}
        >
          <span className="hp-logo-mark">
            <BrandMark size={23} />
          </span>
          <span className="hp-logo-text">HomePilot</span>
        </Link>
        <button
          type="button"
          className="hp-icon-btn"
          title={mobile ? "Close navigation" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={mobile ? "Close navigation" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={mobile ? onCloseMobile : onToggleCollapse}
        >
          {mobile ? <X /> : <PanelLeft />}
        </button>
      </div>

      <label
        className="hp-household"
        title={activeHome?.name || "Switch household"}
      >
        <span className="hp-household-badge" aria-hidden="true">
          {homeInitial}
        </span>
        <span className="hp-household-name">{activeHome?.name}</span>
        <ChevronsUpDown className="hp-household-chevron" aria-hidden="true" />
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

      <nav className="hp-nav">
        <div className="hp-nav-group">{primaryNav.map(renderNavLink)}</div>
        <div className="hp-nav-divider" role="separator" />
        <div className="hp-nav-group">{secondaryNav.map(renderNavLink)}</div>
        <div className="hp-nav-spacer" />
        <div className="hp-nav-group">
          {renderNavLink(["Settings", "/settings/", Settings])}
        </div>
      </nav>

      <div className="hp-sidebar-footer">
        <div className="hp-profile">
          <i className="hp-avatar" aria-hidden="true">
            {userInitial}
          </i>
          <div className="hp-profile-meta">
            <span className="hp-profile-name">{app.user}</span>
            <span className="hp-profile-role">{activeHome?.name}</span>
          </div>
          <form action="/logout/" method="post">
            <input type="hidden" name="csrfmiddlewaretoken" value={app.csrf} />
            <button
              type="submit"
              className="hp-icon-btn"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
