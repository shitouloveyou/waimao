"use client";

import { useEffect, useRef } from "react";
import { BarChart3, Calculator, CheckSquare, ClipboardList, FileText, Inbox, Package, Settings, Users } from "lucide-react";

const items = [
  { id: "operations", label: "运营管理", icon: BarChart3 },
  { id: "products", label: "产品管理", icon: Package },
  { id: "inquiries", label: "客户询盘", icon: Inbox },
  { id: "crm", label: "客户管理", icon: Users },
  { id: "quotes", label: "报价单", icon: FileText },
  { id: "orders", label: "订单履约", icon: ClipboardList },
  { id: "workflow", label: "业务流程", icon: CheckSquare },
  { id: "logistics", label: "物流测算", icon: Calculator },
  { id: "settings", label: "网站设置", icon: Settings },
] as const;
export type AdminTab = typeof items[number]["id"];
export const adminTabLabel = (tab: AdminTab) => items.find(item => item.id === tab)!.label;

export default function AdminNavigation({ tab, onChange, unread }: { tab: AdminTab; onChange: (tab: AdminTab) => void; unread: number }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = nav.current;
    if (!root) return;
    const update = () => {
      const button = root.querySelector<HTMLButtonElement>('[aria-current="page"]');
      if (!button) return;
      root.style.setProperty("--nav-x", `${button.offsetLeft}px`);
      root.style.setProperty("--nav-y", `${button.offsetTop}px`);
      root.style.setProperty("--nav-w", `${button.offsetWidth}px`);
      root.style.setProperty("--nav-h", `${button.offsetHeight}px`);
      root.dataset.ready = "true";
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    root.querySelectorAll("button").forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [tab, unread]);
  return <nav className="admin-navigation" ref={nav} aria-label="后台功能导航">
    <div className="admin-nav-indicator" aria-hidden="true" />
    {items.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => onChange(id)}><Icon aria-hidden="true"/><span>{label}</span>{id === "inquiries" && unread > 0 && <i aria-label={`${unread} 条未查看询盘`}>{unread}</i>}</button>)}
  </nav>;
}
