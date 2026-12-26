// The signed-in application layout: a persistent left sidebar + a topbar,
// with the routed page rendered in the scrolling content column.
// Marketing pages (/, /login, /register) use MarketingNav instead.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { getSocket, disconnectSocket } from "../lib/socket";
import Icon from "./Icon";
import { useConnections } from "./Connect";
import NotificationBell from "./Notifications";
import { Avatar, cx } from "./ui";

/* ------------------------------------------------------------- nav config */

// Each area is one button on the rail; its items fill the panel beside it.
// `short` is the rail label, `title` heads the panel. For students the titles
// are the questions a family asks, in the order they usually come up.
const HOME = {
  short: "Home", icon: "home", title: "Home",
  items: [
    { to: "/dashboard", label: "Dashboard", hint: "Where you stand today" },
    { to: "/profile", label: "Your profile", hint: "What every tool reads" },
  ],
};

const AREAS = {
  student: [
    HOME,
    {
      short: "Decide", icon: "compass", title: "Where should I go?",
      items: [
        { to: "/decision-report", label: "Decision Report", hint: "Compare up to 3 countries" },
        { to: "/destination-advisor", label: "Destination Advisor", hint: "Ask about life in a city" },
        { to: "/compatibility", label: "Compatibility", hint: "How well a country suits you" },
        { to: "/success-path", label: "Success Paths", hint: "Outcomes for similar profiles" },
      ],
    },
    {
      short: "Get in", icon: "graduation", title: "Can I get in?",
      items: [
        { to: "/eligibility", label: "Eligibility Check", hint: "See and close your gaps" },
        { to: "/universities", label: "Universities", hint: "Search and shortlist" },
        { to: "/email-composer", label: "Email Composer", hint: "Write to a supervisor" },
      ],
    },
    {
      short: "Afford", icon: "wallet", title: "Can we afford it?",
      items: [
        { to: "/cost-predictor", label: "Cost Predictor", hint: "First-year budget in taka" },
        { to: "/scholarships", label: "Scholarships", hint: "Refreshed every day" },
        { to: "/financial-risk", label: "Risk & Savings", hint: "Shortfall and monthly plan" },
      ],
    },
    {
      short: "Move", icon: "passport", title: "Am I ready to move?",
      items: [
        { to: "/visa-checklist", label: "Visa Checklist", hint: "Documents to collect" },
        { to: "/survival-guide", label: "Survival Guide", hint: "Halal food, mosques, transit" },
        { to: "/job-pr", label: "Jobs & PR Points", hint: "Working and staying on" },
      ],
    },
    {
      short: "Ask", icon: "users", title: "Who can I ask?",
      items: [
        { to: "/mentors", label: "Find a Mentor", hint: "Verified and matched to you" },
        { to: "/network-map", label: "Network Map", hint: "Bangladeshis already abroad" },
        { to: "/forum", label: "Forum", hint: "Ask the community" },
        { to: "/forum/insights", label: "Forum Insights", hint: "What people talk about" },
      ],
    },
  ],
  mentor: [
    HOME,
    {
      short: "Forum", icon: "users", title: "Community",
      items: [
        { to: "/forum", label: "Forum", hint: "Answer open questions" },
        { to: "/forum/insights", label: "Forum Insights", hint: "What people talk about" },
        { to: "/scholarships", label: "Scholarships", hint: "Refreshed every day" },
        { to: "/success-path", label: "Success Paths", hint: "Outcomes for similar profiles" },
      ],
    },
  ],
  admin: [
    HOME,
    {
      short: "Review", icon: "shield", title: "Waiting for review",
      items: [
        { to: "/admin/mentors", label: "Mentor applications", hint: "Approve or reject" },
        { to: "/admin/scholarships", label: "Scholarship review", hint: "Check collected entries" },
      ],
    },
    {
      short: "Collect", icon: "chart", title: "Scholarship aggregator",
      items: [
        { to: "/admin/aggregator", label: "Aggregator Dashboard", hint: "Runs and totals" },
        { to: "/admin/aggregator/duplicates", label: "Resolve Duplicates", hint: "Merge, keep or delete" },
      ],
    },
  ],
};

// Sits at the foot of the rail for students and mentors, and carries counts.
const INBOX = {
  short: "Inbox", icon: "message", title: "Inbox", foot: true,
  items: [
    { to: "/chat", label: "Messages", hint: "Your conversations", badge: "unread" },
    { to: "/bookings", label: "Sessions", hint: "Mentoring calls" },
    { to: "/connections", label: "My Network", hint: "Connections and requests", badge: "requests" },
  ],
};

/* -------------------------------------------------------------- sidebar */

function Count({ value, className }) {
  if (!value) return null;
  return (
    <span className={cx("rounded-full bg-red-600 px-1.5 text-[11px] font-semibold leading-[18px] text-white", className)}>
      {value > 9 ? "9+" : value}
    </span>
  );
}

function RailButton({ area, selected, current, count, onSelect }) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} aria-controls="nav-panel"
      className={cx(
        "relative flex w-full flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium transition-colors",
        "focus-visible:outline-white",
        area.foot && "mt-auto",
        selected ? "bg-white/15 text-white" : "text-rail-text hover:bg-white/[0.07] hover:text-white"
      )}>
      <Icon name={area.icon} className="h-5 w-5" />
      {area.short}
      {/* the page you are on, when you are browsing another area */}
      {current && !selected && (
        <span className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-amber-300" />
      )}
      <Count value={count} className="absolute right-1.5 top-1" />
    </button>
  );
}

function PanelLink({ item, count, onNavigate }) {
  return (
    <NavLink to={item.to} end onClick={onNavigate}
      className={({ isActive }) =>
        cx("flex items-start gap-2 rounded-lg px-3 py-2 transition-colors", isActive ? "bg-panel-active" : "hover:bg-panel-hover")
      }
    >
      {({ isActive }) => (
        <>
          <span className="min-w-0 flex-1">
            <span className={cx("block truncate text-sm text-ink-900", isActive ? "font-bold" : "font-medium")}>{item.label}</span>
            <span className="block truncate text-xs text-panel-muted">{item.hint}</span>
          </span>
          <Count value={count} className="mt-0.5" />
        </>
      )}
    </NavLink>
  );
}

// Where this student is heading, from their profile. It is what every tool
// scores against, so it stays in view and links to the place to change it.
function RouteSummary({ profile, onNavigate }) {
  const country = profile?.preferredCountry;
  const budget = profile?.budgetUSD;
  return (
    <Link to="/profile" onClick={onNavigate}
      className="mx-5 block shrink-0 border-y border-panel-line py-3 text-panel-muted transition-colors hover:text-ink-900">
      <span className="block truncate text-[13px] font-semibold text-ink-900">
        {country ? `Heading to ${country}` : "Where are you heading?"}
      </span>
      <span className="block truncate text-xs">
        {!country ? "Set a target country" : budget ? `$${budget.toLocaleString("en-US")} a year` : "Add your yearly budget"}
      </span>
    </Link>
  );
}

function SidebarContent({ user, unread, requests, onNavigate, onLogout }) {
  const { pathname } = useLocation();
  const areas = [...(AREAS[user.role] ?? AREAS.student), ...(user.role === "admin" ? [] : [INBOX])];
  const counts = { unread, requests };
  const current = Math.max(areas.findIndex((a) => a.items.some((i) => i.to === pathname)), 0);
  const [selected, setSelected] = useState(current);

  // Arriving on a page from anywhere (a card, a link) shows its area.
  useEffect(() => setSelected(current), [current, pathname]);

  const area = areas[selected] ?? areas[0];

  return (
    <div className="flex h-full">
      <nav aria-label="Areas" className="flex w-[72px] shrink-0 flex-col gap-1 overflow-y-auto bg-rail px-1.5 pb-3">
        {/* brand — goes to the public home page, not the dashboard */}
        <Link to="/" onClick={onNavigate} aria-label="GradBridge home page"
          className="flex h-16 shrink-0 items-center justify-center text-white focus-visible:outline-white">
          <Icon name="bridge" className="h-7 w-7" strokeWidth={2} />
        </Link>
        {areas.map((a, i) => (
          <RailButton key={a.short} area={a} selected={selected === i} current={current === i}
            count={a.items.reduce((n, item) => n + (counts[item.badge] ?? 0), 0)}
            onSelect={() => setSelected(i)} />
        ))}
      </nav>

      <div id="nav-panel" className="flex min-w-0 flex-1 flex-col border-r border-panel-line bg-panel">
        <p className="flex h-16 shrink-0 items-center px-5 text-base font-extrabold tracking-tight text-ink-900">GradBridge</p>

        {(AREAS[user.role] ?? AREAS.student) === AREAS.student && (
          <RouteSummary profile={user.studentProfile} onNavigate={onNavigate} />
        )}

        <nav aria-label={area.title} className="flex-1 overflow-y-auto px-2 py-4">
          <p className="mb-2 px-3 text-base font-bold tracking-tight text-ink-900">{area.title}</p>
          <div className="space-y-0.5">
            {area.items.map((item) => (
              <PanelLink key={item.to} item={item} count={counts[item.badge]} onNavigate={onNavigate} />
            ))}
          </div>
        </nav>

        {/* account */}
        <div className="flex shrink-0 items-center gap-1 border-t border-panel-line p-3">
          <Link to="/profile" onClick={onNavigate} title="Your profile"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-panel-hover">
            <Avatar name={user.name} photo={user.photo} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink-900">{user.name}</span>
              <span className="block truncate text-xs capitalize text-panel-muted">{user.role}</span>
            </span>
          </Link>
          <button type="button" onClick={onLogout} aria-label="Log out" title="Log out"
            className="shrink-0 rounded-lg p-2 text-panel-muted transition-colors hover:bg-panel-hover hover:text-ink-900">
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- shell */

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pendingCount } = useConnections();

  const refreshUnread = useCallback(() => {
    api("/api/chat/unread-count").then((d) => setUnread(d.count)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || user.role === "admin") return;
    refreshUnread();
    const socket = getSocket();
    socket?.on("inbox:update", refreshUnread);
    return () => socket?.off("inbox:update", refreshUnread);
  }, [user, refreshUnread]);

  // Navigating closes the mobile drawer.
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  // The drawer is a modal dialog, so it owes the same contract as one:
  // Escape closes it, Tab stays inside it, and focus returns to the button
  // that opened it. Without this a keyboard user tabbed straight through the
  // drawer into the page sitting behind the scrim.
  const drawerRef = useRef(null);
  const drawerTriggerRef = useRef(null);

  useEffect(() => {
    if (!drawerOpen) return;

    // Capture the trigger now: by cleanup time the ref may point elsewhere.
    const trigger = drawerTriggerRef.current;

    const focusables = () =>
      [...(drawerRef.current?.querySelectorAll(
        'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])'
      ) ?? [])].filter((el) => el.offsetParent !== null);

    const raf = requestAnimationFrame(() => focusables()[0]?.focus());

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !drawerRef.current?.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [drawerOpen]);

  // Lock body scroll while the drawer is open.
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  const handleLogout = () => {
    disconnectSocket();
    logout();
    navigate("/");
  };

  if (!user) return children;

  return (
    <div className="flex min-h-screen">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[284px] lg:block print:hidden">
        <SidebarContent user={user} unread={unread} requests={pendingCount} onLogout={handleLogout} />
      </aside>

      {/* mobile drawer */}
      {drawerOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-ink-900/40 backdrop-blur-sm lg:hidden"
            onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Main menu"
            className="fixed inset-y-0 left-0 z-50 w-[300px] max-w-[88vw] shadow-2xl lg:hidden">
            <SidebarContent user={user} unread={unread} requests={pendingCount}
              onNavigate={() => setDrawerOpen(false)} onLogout={handleLogout} />
          </aside>
        </>
      )}

      {/* content column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[284px] print:pl-0">
        <Topbar user={user} unread={unread}
          drawerOpen={drawerOpen} drawerTriggerRef={drawerTriggerRef}
          onOpenDrawer={() => setDrawerOpen(true)} />
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- topbar */

function Topbar({ user, unread, onOpenDrawer, drawerOpen, drawerTriggerRef }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cx(
        "glass sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 px-4 transition-shadow sm:px-6 print:hidden",
        scrolled ? "border-b border-slate-200/70 shadow-[0_1px_12px_rgb(15_23_42/0.05)]" : "border-b border-transparent"
      )}
    >
      <button ref={drawerTriggerRef} onClick={onOpenDrawer} aria-label="Open menu"
        aria-expanded={drawerOpen} aria-haspopup="dialog"
        className="relative -ml-1 rounded-lg p-2 text-ink-700 transition-colors hover:bg-slate-100 lg:hidden">
        <Icon name="menu" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
        )}
      </button>

      {/* brand shows on mobile where the sidebar is hidden */}
      <Link to="/" className="flex items-center gap-2 lg:hidden">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-white">
          <Icon name="bridge" className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className="text-sm font-extrabold tracking-tight text-ink-900">
          Grad<span className="text-brand-600">Bridge</span>
        </span>
      </Link>

      <div className="ml-auto flex items-center gap-1.5">
        <Link to="/chat" aria-label="Messages"
          className="relative rounded-lg p-2 text-ink-500 transition-colors hover:bg-white/70 hover:text-ink-900">
          <Icon name="message" className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
          )}
        </Link>
        <NotificationBell />
        <Link to="/profile" className="rounded-full p-0.5 transition-shadow hover:shadow-[var(--shadow-card)]">
          <Avatar name={user.name} photo={user.photo} size="sm" />
        </Link>
      </div>
    </header>
  );
}
