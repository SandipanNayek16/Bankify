"use client";

import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import type { DemoNotification } from "@/lib/demo-bank";

export default function NotificationCenter({ notifications, onAction }: { notifications: DemoNotification[]; onAction: (action: "read" | "read-all" | "delete" | "delete-all", id?: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const unreadCount = notifications.filter((item) => !item.readAt).length;
  return <div className="notification-center">
    <button type="button" className="icon-button notification-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}><Bell size={18} />{unreadCount > 0 && <i />}</button>
    {open && <section className="notification-popover" role="dialog" aria-label="Notifications">
      <div className="notification-popover-head"><div><strong>Notifications</strong><span>{unreadCount ? `${unreadCount} unread` : "All caught up"}</span></div><div>{unreadCount > 0 && <button type="button" className="icon-button" aria-label="Mark all notifications read" onClick={() => void onAction("read-all")}><CheckCheck size={16} /></button>}<button type="button" className="icon-button" aria-label="Delete all notifications" onClick={() => void onAction("delete-all")}><Trash2 size={15} /></button></div></div>
      <div className="notification-list">{notifications.map((item) => <article className={`notification-item ${item.readAt ? "notification-read" : ""}`} key={item.id}>
        <div className="notification-item-copy"><strong>{item.title}</strong><p>{item.body}</p><time dateTime={item.createdAt}>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(item.createdAt))}</time></div>
        <div className="notification-item-actions">{!item.readAt && <button type="button" className="icon-button" aria-label={`Mark ${item.title} read`} onClick={() => void onAction("read", item.id)}><CheckCheck size={15} /></button>}<button type="button" className="icon-button" aria-label={`Delete ${item.title}`} onClick={() => void onAction("delete", item.id)}><Trash2 size={14} /></button></div>
      </article>)}{notifications.length === 0 && <p className="notification-empty">You don’t have any notifications yet.</p>}</div>
      <p className="notification-footnote">In-app reminders only. No external notifications are sent.</p>
    </section>}
  </div>;
}
