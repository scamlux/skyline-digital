import type { Project } from "@/data/projects";

/** Тип проекта/услуги → категория кейсов в портфолио (для подбора иллюстраций). */
export const CASE_CATEGORY: Record<string, Project["category"] | null> = {
  website: "web",
  webApp: "web",
  mobileApp: "mobile",
  ai: "ai",
  automation: "automation",
  uiux: null,
};
