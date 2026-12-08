"use client";
import { HikesLink } from "./hikes-view";
import { GuideProfileLink } from "./guides-view";
import "./admin-view.css";
import { RentalLinks } from "./equipment-view";

export function AdminSectionLinks() {
  return <div className="admin-section-links"><HikesLink admin/><GuideProfileLink admin/><RentalLinks admin/></div>;
}
