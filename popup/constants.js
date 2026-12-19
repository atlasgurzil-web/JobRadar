import { LINKEDIN_JOBS_STORAGE_KEY } from "../shared/jobs.js";

export const STORAGE_KEYS = {
  SKILLS: "skills_list",
  CELL_CLICKS: "cell_clicks",
  DAY_CLICKS: "day_clicks",
  PRESETS_SEEDED_V2: "presets_seeded_v2",
  LINKEDIN_JOBS: LINKEDIN_JOBS_STORAGE_KEY
};

export const JOBS_DB_PAGE_SIZE = 50;

export const JOBS_FILTER_LABELS = {
  all: "Toutes",
  "consultée": "Consultées",
  "envoyée": "Envoyées",
  incertaine: "Incertaines"
};

export const MAX_DAY_CLICKS_DAYS = 180;
export const MAX_IMPORT_FILE_BYTES = 1024 * 1024;

export const DEFAULT_SKILLS = [
  "JavaScript",
  "TypeScript",
  "Python",
  "HTML / CSS",
  "React",
  "Next.js",
  "Vue.js",
  "Angular",
  "Svelte",
  "Tailwind CSS",
  "Redux",
  "Vite",
  "Node.js",
  "Express.js",
  "NestJS",
  "REST API",
  "GraphQL",
  "SQL",
  "PostgreSQL",
  "MongoDB",
  "Prisma",
  "Git",
  "Docker",
  "CI/CD",
  "Jest",
  "Playwright",
  "AWS",
  "Linux",
  "Frontend Developer",
  "Full Stack Developer"
];

export const PLATFORMS = [
  {
    label: "ln jobs",
    title: "Rechercher sur LinkedIn Jobs",
    buildUrl: (query) => `https://www.linkedin.com/jobs/search/?keywords=${query}`
  },
  {
    label: "ln posts",
    title: "Rechercher dans les posts LinkedIn",
    buildUrl: (query) => `https://www.linkedin.com/search/results/content/?keywords=${query}`
  },
  {
    label: "remotely",
    title: "Rechercher sur Remotely (We Work Remotely)",
    buildUrl: (query) => `https://weworkremotely.com/remote-jobs/search?term=${query}`
  },
  {
    label: "twitter",
    title: "Rechercher sur Twitter / X",
    buildUrl: (query) => `https://x.com/search?q=${query}`
  }
];
