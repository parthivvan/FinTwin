import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import { motion } from "framer-motion";
import {
  Home,
  LayoutDashboard,
  MessageCircle,
  Zap,
  FileText,
  Users,
} from "lucide-react";

import { cn } from "@/lib/utils";

const navItems = [
  { label: "Home", icon: Home, route: "/" },
  { label: "Dashboard", icon: LayoutDashboard, route: "/dashboard" },
  { label: "AI Chat", icon: MessageCircle, route: "/chat" },
  { label: "Scenarios", icon: Zap, route: "/scenarios" },
  { label: "Ledger", icon: FileText, route: "/records" },
  { label: "Agents", icon: Users, route: "/agents" },
];

export function BottomNavBar({ className, stickyBottom = false }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Derive activeIndex from the current route
  const getActiveIndex = useCallback(() => {
    const idx = navItems.findIndex((item) => {
      if (item.route === "/") return location.pathname === "/";
      return location.pathname.startsWith(item.route);
    });
    return idx >= 0 ? idx : 0;
  }, [location.pathname]);

  const [activeIndex, setActiveIndex] = useState(getActiveIndex);

  // Sync when location changes (e.g. from the top navbar or browser back/forward)
  useEffect(() => {
    setActiveIndex(getActiveIndex());
  }, [getActiveIndex]);

  const handleTap = (idx) => {
    setActiveIndex(idx);
    navigate(navItems[idx].route);
  };

  return (
    <motion.nav
      initial={{ y: 20, scale: 0.95, opacity: 0 }}
      animate={{ y: 0, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 350, damping: 25 }}
      role="navigation"
      aria-label="Bottom Navigation Dock"
      className={cn(
        "md:hidden rounded-[var(--radius)] flex items-center justify-around p-1 shadow-[var(--shadow)] max-w-[calc(100vw-20px)] sm:max-w-[480px] h-[52px]",
        "bg-[var(--bg-card)] border border-[var(--border)]",
        stickyBottom && "fixed inset-x-0 bottom-4 mx-auto z-40 w-fit",
        className,
      )}
    >
      {navItems.map((item, idx) => {
        const Icon = item.icon;
        const isActive = activeIndex === idx;

        return (
          <motion.button
            key={item.label}
            whileTap={{ scale: 0.93 }}
            className={cn(
              "flex items-center gap-0 px-2 sm:px-3 py-1.5 rounded-[var(--btn)] transition-all duration-200 relative h-9 min-w-[36px] sm:min-w-[42px]",
              isActive
                ? "bg-[var(--soft)] text-[var(--accent)] font-bold gap-1.5"
                : "bg-transparent text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--soft)]",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer",
            )}
            onClick={() => handleTap(idx)}
            aria-label={item.label}
            type="button"
          >
            <Icon
              size={18}
              strokeWidth={isActive ? 2.5 : 2}
              aria-hidden
              className="transition-transform duration-200 flex-shrink-0"
            />

            <motion.div
              initial={false}
              animate={{
                width: isActive ? "auto" : "0px",
                opacity: isActive ? 1 : 0,
                marginLeft: isActive ? "6px" : "0px",
              }}
              transition={{
                width: { type: "spring", stiffness: 350, damping: 30 },
                opacity: { duration: 0.18 },
                marginLeft: { duration: 0.18 },
              }}
              className="overflow-hidden flex items-center max-w-[90px]"
            >
              <span
                className={cn(
                  "font-semibold text-xs whitespace-nowrap select-none transition-opacity duration-200 overflow-hidden text-ellipsis leading-none",
                  isActive ? "text-[var(--accent)]" : "opacity-0",
                )}
                title={item.label}
              >
                {item.label}
              </span>
            </motion.div>
          </motion.button>
        );
      })}
    </motion.nav>
  );
}

export default BottomNavBar;
