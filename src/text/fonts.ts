// public/fonts/fonts.json says which file and weight draws each text role.

const FONT_ROLES = ['display', 'stencil', 'mono'] as const;
export type FontRole = (typeof FONT_ROLES)[number];

interface RoleEntry {
  file: string;
  weight: number;
  fallback: string;
}

interface LoadedRole extends RoleEntry {
  family: string;
}

let roles: Record<FontRole, LoadedRole> | undefined;
let pending: Promise<void> | undefined;

const fontUrl = (file: string) => new URL(`${import.meta.env.BASE_URL}fonts/${file}`, document.baseURI).href;

async function readManifest(): Promise<Record<FontRole, RoleEntry>> {
  const response = await fetch(fontUrl('fonts.json'));
  if (!response.ok) throw new Error(`fonts/fonts.json could not be read (status ${response.status}).`);
  const manifest = (await response.json()) as { roles?: Partial<Record<string, RoleEntry>> };
  const entries = {} as Record<FontRole, RoleEntry>;
  for (const role of FONT_ROLES) {
    const entry = manifest.roles?.[role];
    if (!entry?.file || !entry.weight) throw new Error(`fonts/fonts.json has no file and weight for the "${role}" role.`);
    entries[role] = { file: entry.file, weight: entry.weight, fallback: entry.fallback ?? 'sans-serif' };
  }
  return entries;
}

async function loadRole(role: FontRole, entry: RoleEntry): Promise<LoadedRole> {
  const family = `Film ${role}`;
  // Each role gets its own face declared at exactly its weight: a variable file is then drawn at
  // that weight, and a static file is never thickened by the browser to imitate it.
  const face = new FontFace(family, `url("${fontUrl(entry.file)}")`, { weight: String(entry.weight), display: 'block' });
  try {
    await face.load();
  } catch {
    throw new Error(`The font file fonts/${entry.file} for the "${role}" role could not be loaded.`);
  }
  document.fonts.add(face);
  const font = `${entry.weight} 100px "${family}"`;
  await document.fonts.load(font);
  if (!document.fonts.check(font)) throw new Error(`The "${role}" font is not ready to draw with.`);
  return { ...entry, family };
}

async function load(): Promise<void> {
  const entries = await readManifest();
  const loaded = await Promise.all(FONT_ROLES.map((role) => loadRole(role, entries[role])));
  roles = Object.fromEntries(FONT_ROLES.map((role, i) => [role, loaded[i]])) as Record<FontRole, LoadedRole>;
}

/** Canvas text only uses a web font once it has loaded, so nothing is drawn before this settles. */
export function loadFonts(): Promise<void> {
  pending ??= load();
  return pending;
}

export function fontFor(role: FontRole): LoadedRole {
  if (!roles) throw new Error('Text was drawn before the fonts finished loading.');
  return roles[role];
}
