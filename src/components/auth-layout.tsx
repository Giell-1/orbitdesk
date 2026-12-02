"use client";

import { useEffect, useState, type ReactNode } from "react";
import OdIcon from "@/components/od-icon";
import { OrbitLogoMark } from "@/components/orbitdesk-logo";
import ThemeToggle from "@/components/theme-toggle";

type AuthLayoutProps = {
  mode: "login" | "register";
  children: ReactNode;
  overlay?: ReactNode;
};

const features = [
  {
    icon: "tickets",
    title: "Helpdesk",
    copy: "Tickets, SLAs, and support queues",
    tone: "green",
  },
  {
    icon: "assets",
    title: "Asset inventory",
    copy: "Equipment, lifecycle, and custody",
    tone: "green",
  },
  {
    icon: "reports",
    title: "Reports & audit",
    copy: "Operational visibility and history",
    tone: "green",
  },
  {
    icon: "users",
    title: "Access control",
    copy: "Role-based permissions and approvals",
    tone: "yellow",
  },
] as const;

const copy = {
  login: {
    eyebrow: "Enterprise IT operations",
    title: "Run IT with",
    accent: "clarity.",
    description:
      "One command center for support, assets, access, and the decisions that keep your organization moving.",
    footer: "Role-based access",
  },
  register: {
    eyebrow: "Request workspace access",
    title: "Your IT workspace,",
    accent: "ready when you are.",
    description:
      "Request an account to manage support requests, equipment, and daily operations in one secure workspace.",
    footer: "Admin-approved accounts",
  },
} as const;

/** Longest entrance animation: 0.58s delay + 0.55s duration on the brand foot. */
const ENTRANCE_MS = 1200;

export default function AuthLayout({ mode, children, overlay }: AuthLayoutProps) {
  const content = copy[mode];
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    // A theme switch paints through a root view transition, and the browser
    // replays every CSS animation that transition captures. Retire the
    // entrance animations once they have played so a switch cannot rerun them
    // and make the shell look like it just reloaded.
    const timer = window.setTimeout(() => setEntered(true), ENTRANCE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main
      className={`od-auth-shell od-auth-shell-${mode}${entered ? " is-entered" : ""}`}
    >
      <div className="od-auth-atmosphere" aria-hidden="true">
        <span className="od-auth-shape od-auth-shape-a" />
        <span className="od-auth-shape od-auth-shape-b" />
        <span className="od-auth-shape od-auth-shape-c" />
        <span className="od-auth-shape od-auth-shape-d" />
        <span className="od-auth-shape od-auth-shape-e" />
      </div>

      <div className="od-auth-layout">
        <aside className="od-auth-brand-panel">
          <div className="od-auth-orbit" aria-hidden="true" />

          <div className="od-auth-brand">
            <span className="od-auth-brand-mark">
              <OrbitLogoMark size={28} />
            </span>
            <span>
              <strong className="od-auth-brand-name">OrbitDesk</strong>
              <span className="od-auth-brand-tag">Enterprise IT operations</span>
            </span>
          </div>

          <div className="od-auth-brand-main">
            <span className="od-auth-eyebrow">{content.eyebrow}</span>
            <h1 className="od-auth-display">
              {content.title}
              <br />
              <span>{content.accent}</span>
            </h1>
            <p className="od-auth-lede">{content.description}</p>

            <div className="od-auth-features">
              {features.map((feature) => (
                <div className="od-auth-feature" data-tone={feature.tone} key={feature.title}>
                  <span className="od-auth-feature-icon">
                    <OdIcon name={feature.icon} size={15} />
                  </span>
                  <span>
                    <strong>{feature.title}</strong>
                    <span>{feature.copy}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="od-auth-brand-foot">
            <span>{content.footer}</span>
            <span className="od-auth-status">
              <i />
              Secure workspace
            </span>
          </div>
        </aside>

        <section className="od-auth-card">
          <div className="od-auth-card-top">
            <div className="od-auth-card-brand">
              <span className="od-auth-card-mark">
                <OrbitLogoMark size={20} />
              </span>
              <span>
                Orbit<strong>Desk</strong>
              </span>
            </div>

            <div className="od-auth-card-actions">
              <span className="od-auth-card-badge">
                <i />
                Secure access
              </span>
              <ThemeToggle className="od-auth-theme" />
            </div>
          </div>

          {children}
        </section>
      </div>

      {overlay}
    </main>
  );
}
