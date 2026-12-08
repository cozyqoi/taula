"use client";
import { HikesLink } from "./hikes-view";
import { GuideProfileLink } from "./guides-view";
import "./admin-view.css";

export function AdminSectionLinks() {
  return <div className="admin-section-links"><HikesLink admin/><GuideProfileLink admin/></div>;
}
