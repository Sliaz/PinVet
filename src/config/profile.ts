import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import type { UserProfile } from "../types.js";

export const DEFAULT_PROFILE_FILENAME = "pinvet.profile.json";

export const userProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    role: z.string().trim().min(2).max(200),
    experienceLevel: z.string().trim().min(1).max(120),
    projects: z.array(z.string().trim().min(1).max(240)).default([]),
    services: z.array(z.string().trim().min(1).max(160)).min(1),
    goal: z.string().trim().min(2).max(240),
    offerSummary: z.string().trim().min(1).max(320).optional(),
    tone: z.enum(["friendly", "professional", "direct", "consultative"]).default("friendly"),
    length: z.enum(["short", "medium", "detailed"]).default("short"),
    channel: z.enum(["email", "whatsapp", "phone", "instagram", "linkedin"]).default("email"),
    language: z.enum(["en", "ro"]).default("en"),
    exclusions: z.array(z.string().trim().min(1).max(160)).default([]),
  })
  .strict();

export interface SavedProfileEntry {
  id: string;
  label: string;
  profile: UserProfile;
  updatedAt: string;
}

interface ProfileStoreFile {
  version: 1;
  profiles: Record<string, SavedProfileEntry>;
}

const profileStoreSchema = z.object({
  version: z.literal(1),
  profiles: z.record(
    z.string(),
    z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      profile: userProfileSchema,
      updatedAt: z.string(),
    }),
  ),
});

export function validateProfile(raw: unknown): UserProfile {
  return userProfileSchema.parse(raw);
}

export function slugifyProfileId(label: string): string {
  const slug = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "default";
}

export function getDefaultProfileStorePath(): string {
  return path.join(os.homedir(), ".config", "pinvet", "profiles.json");
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function loadProfile(
  profilePath = path.resolve(process.cwd(), DEFAULT_PROFILE_FILENAME),
): Promise<UserProfile | null> {
  const resolved = path.resolve(profilePath);
  if (!(await fileExists(resolved))) {
    return null;
  }
  const rawText = await readFile(resolved, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Invalid JSON in profile file ${resolved}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  return validateProfile(parsed);
}

export async function saveProfile(
  profile: UserProfile,
  profilePath = path.resolve(process.cwd(), DEFAULT_PROFILE_FILENAME),
): Promise<string> {
  const valid = validateProfile(profile);
  const resolved = path.resolve(profilePath);
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, `${JSON.stringify(valid, null, 2)}\n`, "utf8");
  return resolved;
}

async function readProfileStore(
  storePath = getDefaultProfileStorePath(),
): Promise<ProfileStoreFile> {
  const resolved = path.resolve(storePath);
  if (!(await fileExists(resolved))) {
    return { version: 1, profiles: {} };
  }
  const rawText = await readFile(resolved, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(
      `Invalid JSON in profiles store ${resolved}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  return profileStoreSchema.parse(parsed);
}

export async function listSavedProfiles(
  storePath = getDefaultProfileStorePath(),
): Promise<SavedProfileEntry[]> {
  const store = await readProfileStore(storePath);
  return Object.values(store.profiles).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export async function getSavedProfile(
  nameOrId: string,
  storePath = getDefaultProfileStorePath(),
): Promise<SavedProfileEntry | null> {
  const store = await readProfileStore(storePath);
  const id = slugifyProfileId(nameOrId);
  if (store.profiles[id]) return store.profiles[id]!;
  const lower = nameOrId.trim().toLowerCase();
  return (
    Object.values(store.profiles).find(
      (entry) =>
        entry.id.toLowerCase() === lower || entry.label.toLowerCase() === lower,
    ) ?? null
  );
}

export async function saveNamedProfile(
  label: string,
  profile: UserProfile,
  storePath = getDefaultProfileStorePath(),
): Promise<{ entry: SavedProfileEntry; storePath: string }> {
  const valid = validateProfile(profile);
  const resolved = path.resolve(storePath);
  const store = await readProfileStore(resolved);
  const cleanLabel = label.trim() || "default";
  const id = slugifyProfileId(cleanLabel);
  const entry: SavedProfileEntry = {
    id,
    label: cleanLabel,
    profile: valid,
    updatedAt: new Date().toISOString(),
  };
  store.profiles[id] = entry;
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  return { entry, storePath: resolved };
}

export async function resolveProfileOption(
  nameOrPath?: string,
  storePath = getDefaultProfileStorePath(),
): Promise<UserProfile | null> {
  if (nameOrPath) {
    // First check if it's an existing file path
    const asPath = path.resolve(nameOrPath);
    if (await fileExists(asPath)) {
      return loadProfile(asPath);
    }
    // Otherwise look up by saved profile name/id
    const saved = await getSavedProfile(nameOrPath, storePath);
    if (saved) return saved.profile;
    throw new Error(
      `Profile "${nameOrPath}" was not found as a file or saved profile name. Run \`pinvet profile\` to create one.`,
    );
  }

  // Auto-discover: prefer local pinvet.profile.json if present, else most recent saved profile
  const local = await loadProfile();
  if (local) return local;
  const saved = await listSavedProfiles(storePath);
  return saved[0]?.profile ?? null;
}
