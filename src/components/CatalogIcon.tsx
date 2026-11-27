"use client";

import React from "react";
import {
  Utensils,
  Coffee,
  Monitor,
  Gamepad2,
  WashingMachine,
  Scissors,
  Stethoscope,
  Wrench,
  Sparkles,
  ShoppingBag,
  BookOpen,
  Tag,
} from "lucide-react";
import { CatalogIconName } from "@/lib/schemas/store";

const ICON_COMPONENTS: Record<
  CatalogIconName,
  React.ComponentType<{ className?: string }>
> = {
  Utensils,
  Coffee,
  Monitor,
  Gamepad2,
  WashingMachine,
  Scissors,
  Stethoscope,
  Wrench,
  Sparkles,
  ShoppingBag,
  BookOpen,
  Tag,
};

export function CatalogIcon({
  name,
  className = "w-4 h-4",
}: {
  name?: CatalogIconName;
  className?: string;
}) {
  const Icon = (name && ICON_COMPONENTS[name]) || Utensils;
  return <Icon className={className} />;
}

