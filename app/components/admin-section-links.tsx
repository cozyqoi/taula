"use client";
import { HikesLink } from "./hikes-view";
import { GuideProfileLink } from "./guides-view";
import {CabinetNavigation} from "./cabinet-navigation";
import { RentalLinks } from "./equipment-view";
import { ReviewLink } from "./reviews";

export function AdminSectionLinks() {
  return <CabinetNavigation><HikesLink admin/><GuideProfileLink admin/><RentalLinks admin/><ReviewLink admin/></CabinetNavigation>;
}
