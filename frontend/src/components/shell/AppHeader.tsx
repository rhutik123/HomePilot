import type { RefObject } from "react";
import { Link } from "react-router-dom";
import { Bell, Menu, Moon, Plus, Search, Sun, X } from "lucide-react";

type Props = {
  title: string;
  dark: boolean;
  chat: boolean;
  pathname: string;
  searching: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  onOpenMenu: () => void;
  onFocusSearch: () => void;
  onSetSearching: (value: boolean) => void;
  onToggleTheme: () => void;
};

export function AppHeader({
  title,
  dark,
  chat,
  pathname,
  searching,
  searchRef,
  onOpenMenu,
  onFocusSearch,
  onSetSearching,
  onToggleTheme,
}: Props) {
  return (
    <header className={`hp-header${searching ? " searching" : ""}`}>
      <button
        type="button"
        className="hp-header-icon hp-mobile-only"
        aria-label="Open menu"
        onClick={onOpenMenu}
      >
        <Menu />
      </button>

      <strong className="hp-header-title">{title}</strong>

      <form
        className="hp-search"
        role="search"
        action="/search/"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            onSetSearching(false);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            searchRef.current?.blur();
            onSetSearching(false);
          }
        }}
      >
        <button
          type="submit"
          className="hp-search-submit"
          aria-label="Submit search"
        >
          <Search />
        </button>
        <input
          ref={searchRef}
          name="q"
          type="search"
          aria-label="Search HomePilot"
          placeholder="Search HomePilot..."
          onFocus={() => onSetSearching(true)}
        />
        {searching ? (
          <button
            type="button"
            className="hp-search-submit"
            aria-label="Close search"
            onClick={() => {
              onSetSearching(false);
              searchRef.current?.blur();
            }}
          >
            <X />
          </button>
        ) : (
          <kbd className="hp-search-kbd">Ctrl K</kbd>
        )}
      </form>

      <div className="hp-header-actions">
        <button
          type="button"
          className="hp-header-icon hp-mobile-only"
          aria-label="Search"
          onClick={onFocusSearch}
        >
          <Search />
        </button>

        <button
          type="button"
          className="hp-header-icon"
          title={dark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          onClick={onToggleTheme}
        >
          {dark ? <Sun /> : <Moon />}
        </button>

        <a
          className="hp-header-icon"
          title="Notifications"
          aria-label="Notifications"
          href="/notifications/"
        >
          <Bell />
        </a>

        {!chat && pathname !== "/bills/upload/" && (
          <Link className="hp-btn-primary" to="/bills/upload/">
            <Plus />
            <span>Add bill</span>
          </Link>
        )}
      </div>
    </header>
  );
}
