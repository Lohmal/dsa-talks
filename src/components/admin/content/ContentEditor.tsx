"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { isPair } from "@/lib/bilingual";
import {
  ActionForm,
  SubmitButton,
  type FormAction,
} from "@/components/admin/forms";
import { inputClass } from "@/components/admin/ui";
import { navigation, type NavItem } from "@/confdsa/config/navigation";
import { emptyAlbumItem, emptyAlbumSection, videoSource } from "@/lib/album";
import { emptySponsor, emptySponsorGroup } from "@/lib/sponsors";
import {
  CHUNK_BYTES,
  MAX_VIDEO_BYTES,
  VIDEO_ACCEPT,
  VIDEO_EXTENSIONS,
} from "@/lib/uploadLimits";
import { fileKeys, labelOf } from "./labels";

// One editor for everything a year shows: it walks the year's content tree and draws a field
// for each value. { tr, en } pairs get a Turkish and an English box side by side, lists can be
// added to, reordered and emptied, switches are checkboxes, file addresses get an upload button.

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Path = (string | number)[];

const isObject = (value: unknown): value is Record<string, Json> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function getAt(root: Json | undefined, path: Path): Json | undefined {
  return path.reduce<Json | undefined>(
    (node, key) => (node as Record<string | number, Json> | undefined)?.[key],
    root,
  );
}

function setAt(root: Json | undefined, path: Path, value: Json): Json {
  if (path.length === 0) return value;
  const [key, ...rest] = path;
  if (Array.isArray(root)) {
    const copy = root.slice();
    copy[key as number] = setAt(root[key as number], rest, value);
    return copy;
  }
  const object = isObject(root) ? root : {};
  return { ...object, [key]: setAt(object[key as string], rest, value) };
}

// An empty copy of a list item, for "add": texts empty, lists empty, switches on (a new date is
// shown, see "visible"). The photo
// frame of a portrait speaker is left out (it only fits that one photo).
function blank(value: Json | undefined): Json | undefined {
  if (typeof value === "string") return "";
  if (typeof value === "number") return 0;
  if (typeof value === "boolean") return true;
  if (Array.isArray(value)) return [];
  if (isPair(value))
    return {
      tr: Array.isArray(value.tr) ? [] : "",
      en: Array.isArray(value.en) ? [] : "",
    };
  if (isObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "frame")
        .map(([key, item]) => [key, blank(item)])
        .filter(([, item]) => item !== undefined),
    );
  }
  return undefined;
}

// A short title for a collapsed list item: its name, title or time.
function summaryOf(item: Json): string {
  if (!isObject(item)) return typeof item === "string" ? item : "";
  const text = (value: Json | undefined) =>
    typeof value === "string"
      ? value
      : isPair(value) && typeof value.tr === "string"
        ? value.tr || String(value.en)
        : "";
  const person = [text(item.given), text(item.surname)]
    .filter(Boolean)
    .join(" ");
  const file = (value: Json | undefined) =>
    typeof value === "string" ? (value.split("/").pop() ?? "") : "";
  return (
    person ||
    text(item.name) ||
    text(item.title) ||
    text(item.label) ||
    text(item.date) ||
    text(item.time) ||
    text(item.caption) ||
    (item.video ? `Video: ${item.video}` : "") ||
    file(item.image)
  );
}

type Ctx = {
  defaults: Json;
  update: (path: Path, value: Json) => void;
  pageLabels: Record<string, string>;
  hidden: Set<string>; // dotted paths not offered (e.g. the event page's parts for a course survey)
};

export default function ContentEditor({
  initial,
  version: openedVersion,
  defaults,
  pageLabels,
  hidden = [],
  saveAction,
}: {
  initial: Json;
  version: string; // of the saved content this editor started from (contentVersion)
  defaults: Json;
  pageLabels: Record<string, string>;
  hidden?: string[];
  saveAction: FormAction;
}) {
  const [content, setContent] = useState<Json>(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [version, setVersion] = useState(openedVersion);
  const serialized = JSON.stringify(content);
  const dirty = serialized !== saved;
  const hiddenKey = hidden.join(",");
  const hiddenSet = useMemo(
    () => new Set(hiddenKey ? hiddenKey.split(",") : []),
    [hiddenKey],
  );
  const tabs = isObject(content)
    ? Object.keys(content).filter((key) => !hiddenSet.has(key))
    : [];
  const [tab, setTab] = useState(tabs[0] ?? "");
  const ctx: Ctx = useMemo(
    () => ({
      defaults,
      pageLabels,
      hidden: hiddenSet,
      update: (path, value) => setContent((root) => setAt(root, path, value)),
    }),
    [defaults, pageLabels, hiddenSet],
  );

  // Leaving the page with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save: FormAction = async (state, formData) => {
    const result = await saveAction(state, formData);
    if (result?.ok) {
      setSaved(String(formData.get("content")));
      if (result.version) setVersion(result.version);
    }
    return result;
  };

  return (
    <div className="space-y-5">
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              tab === key
                ? "bg-ink text-white"
                : "bg-white text-ink ring-1 ring-line hover:ring-ink/30"
            }`}
          >
            {labelOf(key)}
          </button>
        ))}
      </div>

      {tab && isObject(content) && (
        <Section ctx={ctx} path={[tab]} value={content[tab]} />
      )}

      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3 shadow-xl shadow-ink/10 ring-1 ring-line">
        <p
          className={`text-sm font-semibold ${dirty ? "text-amber-700" : "text-muted"}`}
        >
          {dirty
            ? "Kaydedilmemiş değişiklikler var."
            : "Bütün değişiklikler kayıtlı."}
        </p>
        <ActionForm action={save} className="flex flex-col items-end">
          <input type="hidden" name="content" value={serialized} />
          <input type="hidden" name="version" value={version} />
          <SubmitButton>Kaydet</SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}

// A tab: its groups (objects) as collapsible boxes; a list (speakers) as a list.
function Section({ ctx, path, value }: { ctx: Ctx; path: Path; value: Json }) {
  if (path[0] === "pages" && isObject(value)) {
    // In menu order, sub-pages under their menu; the home page is always on.
    const toggle = (
      item: NavItem,
      depth: number,
      parentOff: boolean,
    ): React.ReactNode => {
      const on = value[item.key] === true;
      return (
        <li key={`${depth}-${item.key}`}>
          {!(depth > 0 && item.key === "registration") ? (
            <label
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 ring-1 ring-line ${depth ? "ml-6" : ""}`}
            >
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">
                  {ctx.pageLabels[item.key] ?? item.key}
                </span>
                <span className="block text-xs text-muted">
                  {item.href}
                  {on && parentOff && " · üst menü kapalı olduğu için görünmez"}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-xs font-bold">
                <span className={on ? "text-emerald-700" : "text-muted"}>
                  {on ? "Açık" : "Kapalı"}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={on}
                  onChange={(event) =>
                    ctx.update([...path, item.key], event.target.checked)
                  }
                  className="size-5 accent-brand"
                />
              </span>
            </label>
          ) : null}
          {item.children && (
            <ul className="mt-2 space-y-2">
              {item.children.map((child) =>
                toggle(child, depth + 1, parentOff || !on),
              )}
            </ul>
          )}
        </li>
      );
    };
    return (
      <Box>
        <p className="mb-4 text-sm text-muted">
          Açık sayfalar menüde görünür. Kapalı sayfalar menüden kalkar ve adresi
          açılmaz (404). Sayfaların yazıları “Metinler” sekmesinde; Kayıt,
          Ücret, Konaklama, Sosyal etkinlikler, Ödüller ve Yayınlar “Bilgi
          sayfaları” altında.
        </p>
        <ul className="space-y-2">
          {navigation
            .filter((item) => item.key !== "home")
            .map((item) => toggle(item, 0, false))}
        </ul>
      </Box>
    );
  }
  if (isObject(value) && !isPair(value)) {
    return (
      <div className="space-y-3">
        {Object.entries(value)
          .filter(([key]) => !ctx.hidden.has([...path, key].join(".")))
          .map(([key, item]) =>
            isObject(item) && !isPair(item) ? (
              <details
                key={key}
                className="group rounded-2xl bg-white shadow-card ring-1 ring-ink/5"
              >
                <summary className="cursor-pointer select-none px-5 py-4 font-extrabold text-ink">
                  {labelOf(key)}
                </summary>
                <div className="space-y-4 border-t border-line px-5 py-5">
                  <Fields ctx={ctx} path={[...path, key]} value={item} />
                </div>
              </details>
            ) : (
              <Box key={key}>
                <Node ctx={ctx} path={[...path, key]} value={item} />
              </Box>
            ),
          )}
      </div>
    );
  }
  return (
    <Box>
      <Node ctx={ctx} path={path} value={value} />
    </Box>
  );
}

function Box({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-ink/5">
      {children}
    </div>
  );
}

// The fields of an object; inside a list, missing fields of the other items are offered too.
function Fields({
  ctx,
  path,
  value,
  template,
}: {
  ctx: Ctx;
  path: Path;
  value: Record<string, Json>;
  template?: Json;
}) {
  const shape = {
    ...(isObject(blank(template))
      ? (blank(template) as Record<string, Json>)
      : {}),
    ...value,
  };
  return (
    <div className="space-y-4">
      {Object.entries(shape)
        .filter(([key]) => !ctx.hidden.has([...path, key].join(".")))
        .map(([key, item]) => (
          <Node
            key={key}
            ctx={ctx}
            path={[...path, key]}
            value={item}
            template={isObject(template) ? template[key] : undefined}
          />
        ))}
    </div>
  );
}

function Node({
  ctx,
  path,
  value,
  template,
}: {
  ctx: Ctx;
  path: Path;
  value: Json;
  template?: Json;
}) {
  const key = path[path.length - 1];
  const label = labelOf(key);
  const file = typeof key === "string" && fileKeys.has(key);

  if (isPair(value)) {
    return Array.isArray(value.tr) || Array.isArray(value.en) ? (
      <Group label={label}>
        <div className="grid gap-4 lg:grid-cols-2">
          {(["tr", "en"] as const).map((lang) => (
            <TextList
              key={lang}
              ctx={ctx}
              path={[...path, lang]}
              items={(value[lang] as string[]) ?? []}
              lang={lang}
            />
          ))}
        </div>
      </Group>
    ) : (
      <Group label={label}>
        <div className="grid gap-3 lg:grid-cols-2">
          {(["tr", "en"] as const).map((lang) => (
            <Text
              key={lang}
              ctx={ctx}
              path={[...path, lang]}
              value={String(value[lang] ?? "")}
              lang={lang}
              file={file}
              // Both languages the same kind of box, so the two sides line up.
              multiline={[value.tr, value.en].some(
                (text) =>
                  String(text).length > 70 || String(text).includes("\n"),
              )}
            />
          ))}
        </div>
      </Group>
    );
  }
  if (typeof value === "string") {
    return (
      <Group label={label}>
        <Text ctx={ctx} path={path} value={value} file={file} />
      </Group>
    );
  }
  if (typeof value === "number") {
    return (
      <Group label={label}>
        <input
          type="number"
          value={value}
          onChange={(event) => ctx.update(path, Number(event.target.value))}
          className={`${inputClass} max-w-40`}
        />
      </Group>
    );
  }
  if (typeof value === "boolean") {
    return (
      <label className="flex items-center gap-3 text-sm font-semibold text-ink">
        <input
          type="checkbox"
          checked={value}
          onChange={(event) => ctx.update(path, event.target.checked)}
          className="size-4 accent-brand"
        />
        {label}
      </label>
    );
  }
  if (Array.isArray(value)) {
    // New items copy the shape of the first one, or of the first item in the code defaults.
    const fromDefaults = getAt(
      ctx.defaults,
      path.map((part) => (typeof part === "number" ? 0 : part)),
    );
    // Album lists start empty, so their items get their shape here.
    const inAlbum = path[0] === "album";
    const inSponsors = path[0] === "sponsors";
    const albumTemplate =
      inAlbum && key === "items"
        ? emptyAlbumItem()
        : inAlbum && key === "sections"
          ? emptyAlbumSection()
          : inSponsors && key === "items"
            ? emptySponsor()
            : inSponsors && key === "groups"
              ? emptySponsorGroup()
              : undefined;
    // Fields added to the code later (e.g. "visible") are offered on items saved before them too.
    const base = Array.isArray(fromDefaults) ? fromDefaults[0] : undefined;
    const itemTemplate =
      isObject(value[0]) && isObject(base)
        ? { ...base, ...value[0] }
        : (value[0] ?? base ?? albumTemplate);
    return (
      <>
        {inAlbum && key === "items" && (
          <AlbumHelp ctx={ctx} path={path} items={value} />
        )}
        <List
          ctx={ctx}
          path={path}
          items={value}
          template={itemTemplate ?? template}
          label={label}
        />
      </>
    );
  }
  if (isObject(value)) {
    return (
      <fieldset className="space-y-4 rounded-2xl p-4 ring-1 ring-line">
        <legend className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">
          {label}
        </legend>
        <Fields ctx={ctx} path={path} value={value} template={template} />
      </fieldset>
    );
  }
  return null;
}

function Group({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold text-ink">{label}</p>
      {children}
    </div>
  );
}

function Text({
  ctx,
  path,
  value,
  lang,
  file,
  multiline,
}: {
  ctx: Ctx;
  path: Path;
  value: string;
  lang?: "tr" | "en";
  file?: boolean;
  multiline?: boolean;
}) {
  // Decided once: switching between a line and a box while typing would lose the cursor.
  const [long] = useState(
    () => multiline ?? (value.length > 70 || value.includes("\n")),
  );
  const props = {
    value,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => ctx.update(path, event.target.value),
    className: `${inputClass} w-full`,
    "aria-label": lang
      ? `${labelOf(path[path.length - 2])} (${lang.toUpperCase()})`
      : String(labelOf(path[path.length - 1])),
  };
  return (
    <div>
      {lang && (
        <span className="mb-1 block text-[0.65rem] font-extrabold uppercase tracking-wider text-muted">
          {lang === "tr" ? "Türkçe" : "English"}
        </span>
      )}
      <div className="flex gap-2">
        {long ? (
          <textarea
            rows={Math.min(8, Math.ceil(value.length / 80) + 1)}
            {...props}
          />
        ) : (
          <input {...props} />
        )}
        {file && (
          <UploadButton
            onUploaded={(url) => ctx.update(path, url)}
            accept={
              path.includes("abstractTemplateUrl")
                ? DOCUMENT_ACCEPT
                : IMAGE_ACCEPT
            }
          />
        )}
      </div>
      {file && value && /\.(png|jpe?g|webp)$/i.test(value) && (
        // eslint-disable-next-line @next/next/no-img-element -- a preview of any address, not a page image
        <img
          src={value}
          alt=""
          className="mt-2 h-20 w-auto rounded-lg object-contain ring-1 ring-line"
        />
      )}
    </div>
  );
}

// Paragraphs of one language: each in its own box, added and removed one by one.
function TextList({
  ctx,
  path,
  items,
  lang,
}: {
  ctx: Ctx;
  path: Path;
  items: string[];
  lang: "tr" | "en";
}) {
  return (
    <div className="space-y-2">
      <span className="block text-[0.65rem] font-extrabold uppercase tracking-wider text-muted">
        {lang === "tr" ? "Türkçe" : "English"}
      </span>
      {items.map((item, index) => (
        <div key={index} className="flex gap-2">
          <textarea
            value={item}
            rows={Math.min(8, Math.ceil(item.length / 80) + 1)}
            onChange={(event) =>
              ctx.update([...path, index], event.target.value)
            }
            className={`${inputClass} w-full`}
            aria-label={`${index + 1}. (${lang.toUpperCase()})`}
          />
          <IconButton
            label="Sil"
            onClick={() =>
              ctx.update(
                path,
                items.filter((_, i) => i !== index),
              )
            }
          >
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      ))}
      <button
        type="button"
        onClick={() => ctx.update(path, [...items, ""])}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"
      >
        <Plus className="size-4" /> Ekle
      </button>
    </div>
  );
}

function List({
  ctx,
  path,
  items,
  template,
  label,
}: {
  ctx: Ctx;
  path: Path;
  items: Json[];
  template?: Json;
  label: string;
}) {
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const copy = items.slice();
    [copy[from], copy[to]] = [copy[to], copy[from]];
    ctx.update(path, copy);
  };
  const empty = blank(template ?? "");
  return (
    <Group label={`${label} (${items.length})`}>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={index}>
            {isObject(item) && !isPair(item) ? (
              <details className="rounded-xl ring-1 ring-line">
                <summary className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 truncate text-sm font-bold text-ink">
                    {index + 1}. {summaryOf(item) || "(boş)"}
                  </span>
                  <ItemControls
                    index={index}
                    count={items.length}
                    move={move}
                    remove={() =>
                      ctx.update(
                        path,
                        items.filter((_, i) => i !== index),
                      )
                    }
                  />
                </summary>
                <div className="border-t border-line p-4">
                  <Fields
                    ctx={ctx}
                    path={[...path, index]}
                    value={item}
                    template={template}
                  />
                </div>
              </details>
            ) : (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Node
                    ctx={ctx}
                    path={[...path, index]}
                    value={item}
                    template={template}
                  />
                </div>
                <ItemControls
                  index={index}
                  count={items.length}
                  move={move}
                  remove={() =>
                    ctx.update(
                      path,
                      items.filter((_, i) => i !== index),
                    )
                  }
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {empty !== undefined && (
        <button
          type="button"
          onClick={() => ctx.update(path, [...items, empty])}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface px-4 py-2 text-sm font-bold text-ink ring-1 ring-line hover:ring-ink/30"
        >
          <Plus className="size-4" /> Yeni ekle
        </button>
      )}
    </Group>
  );
}

function ItemControls({
  index,
  count,
  move,
  remove,
}: {
  index: number;
  count: number;
  move: (from: number, to: number) => void;
  remove: () => void;
}) {
  const stop = (fn: () => void) => (event: React.MouseEvent) => {
    event.preventDefault();
    fn();
  };
  return (
    <span className="flex shrink-0 gap-1">
      <IconButton
        label="Yukarı taşı"
        disabled={index === 0}
        onClick={stop(() => move(index, index - 1))}
      >
        <ArrowUp className="size-4" />
      </IconButton>
      <IconButton
        label="Aşağı taşı"
        disabled={index === count - 1}
        onClick={stop(() => move(index, index + 1))}
      >
        <ArrowDown className="size-4" />
      </IconButton>
      <IconButton
        label="Sil"
        onClick={stop(
          () =>
            confirm(
              "Bu öğe silinsin mi? (Kaydet’e basana kadar geri alınabilir.)",
            ) && remove(),
        )}
      >
        <Trash2 className="size-4" />
      </IconButton>
    </span>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: (event: React.MouseEvent) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 shrink-0 place-items-center rounded-lg text-muted ring-1 ring-line transition-colors hover:text-brand disabled:opacity-40"
    >
      {children}
    </button>
  );
}

// Sends a video to /admin/upload/video in CHUNK_BYTES pieces, in order; answers its address.
async function uploadVideo(
  file: File,
  onProgress: (percent: number) => void,
): Promise<string> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!(VIDEO_EXTENSIONS as readonly string[]).includes(extension))
    throw new Error("yalnızca MP4, MOV veya WebM yüklenebilir");
  if (file.size > MAX_VIDEO_BYTES)
    throw new Error("video 4 GB’tan büyük olamaz");
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const total = Math.max(1, Math.ceil(file.size / CHUNK_BYTES));
  for (let index = 0; index < total; index++) {
    const piece = file.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES);
    const query = new URLSearchParams({
      id,
      index: String(index),
      total: String(total),
      ext: extension,
    });
    // A dropped connection is tried again a few times before giving up.
    let response: Response | null = null;
    for (let attempt = 0; attempt < 3 && !response?.ok; attempt++) {
      response = await fetch(`/admin/upload/video?${query}`, {
        method: "POST",
        body: piece,
      }).catch(() => null);
      if (response && response.status < 500 && !response.ok) break;
    }
    if (!response?.ok)
      throw new Error(
        (response && (await response.text())) || "bağlantı koptu",
      );
    onProgress(Math.round(((index + 1) / total) * 100));
    if (index === total - 1)
      return ((await response.json()) as { url: string }).url;
  }
  throw new Error("yüklenemedi");
}

// Above the photos and videos of an album section: how it works, several photos at once,
// videos (uploaded in pieces, with progress) and a check of the video addresses.
function AlbumHelp({
  ctx,
  path,
  items,
}: {
  ctx: Ctx;
  path: Path;
  items: Json[];
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const badVideos = items.filter(
    (item) =>
      isObject(item) &&
      typeof item.video === "string" &&
      item.video &&
      !videoSource(item.video),
  ).length;

  // Uploads the chosen files one by one and adds each finished one to the section.
  const upload = async (
    files: File[],
    send: (file: File, label: string) => Promise<Json>,
  ) => {
    const added: Json[] = [];
    const failed: string[] = [];
    for (const [index, file] of files.entries()) {
      try {
        added.push(await send(file, `${index + 1} / ${files.length}`));
      } catch (error) {
        failed.push(
          `${file.name}: ${error instanceof Error ? error.message : "yüklenemedi"}`,
        );
      }
    }
    setProgress("");
    setErrors(failed);
    if (added.length) ctx.update(path, [...items, ...added]);
  };

  const sendPhoto = async (file: File, label: string) => {
    setProgress(`Fotoğraf ${label} yükleniyor…`);
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/admin/upload?size=large", {
      method: "POST",
      body,
    }).catch(() => null);
    if (!response?.ok)
      throw new Error((response && (await response.text())) || "yüklenemedi");
    return {
      ...emptyAlbumItem(),
      image: ((await response.json()) as { url: string }).url,
    };
  };
  const sendVideo = async (file: File, label: string) => {
    setProgress(`Video ${label} yükleniyor… %0`);
    const url = await uploadVideo(file, (percent) =>
      setProgress(`Video ${label} yükleniyor… %${percent}`),
    );
    return { ...emptyAlbumItem(), video: url };
  };

  const pick = (
    input: React.RefObject<HTMLInputElement | null>,
    accept: string,
    send: typeof sendPhoto,
  ) => (
    <input
      ref={input}
      type="file"
      multiple
      accept={accept}
      className="hidden"
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (files.length) void upload(files, send);
      }}
    />
  );
  const button =
    "inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 font-bold text-white disabled:opacity-60";

  return (
    <div className="mb-5 space-y-3 rounded-xl bg-surface p-4 text-sm text-muted ring-1 ring-line">
      <p>
        Fotoğraflar (JPG, PNG, WebP; en çok 9 MB) küçültülüp sunucuya
        kaydedilir. Videolar (MP4, MOV, WebM; en çok 4 GB) olduğu gibi sunucuya
        yüklenir ve albümde oynatılır; ziyaretçi orijinalini indirebilir. Video
        yüklenirken bu sayfadan ayrılmayın. Kapak için bir videoya ayrıca
        fotoğraf da ekleyebilirsiniz. YouTube ya da Vimeo bağlantısı da{" "}
        <strong>Video</strong> alanına yapıştırılabilir. Albüm sayfasını{" "}
        {ctx.pageLabels.album
          ? "“Yayındaki sayfalar” sekmesinden"
          : "bu sekmenin başındaki “Yayında” kutusuyla"}{" "}
        açıp kapatın.
      </p>
      {badVideos > 0 && (
        <p className="font-semibold text-brand">
          {badVideos} video adresi tanınmadı; yüklenmiş bir video ya da YouTube
          / Vimeo bağlantısı olmalı.
        </p>
      )}
      {pick(photoInput, "image/png,image/jpeg,image/webp", sendPhoto)}
      {pick(videoInput, VIDEO_ACCEPT, sendVideo)}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!progress}
          onClick={() => photoInput.current?.click()}
          className={button}
        >
          {progress ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Upload className="size-4" />
          )}
          {progress || "Fotoğraf yükle (birden çok)"}
        </button>
        {!progress && (
          <button
            type="button"
            onClick={() => videoInput.current?.click()}
            className={button}
          >
            <Upload className="size-4" /> Video yükle
          </button>
        )}
      </div>
      {errors.map((error) => (
        <p key={error} className="font-semibold text-brand">
          {error}
        </p>
      ))}
      <p className="text-xs">
        Yüklenenler listeye eklenir; kalıcı olması için en alttaki{" "}
        <strong>Kaydet</strong>’e basın.
      </p>
    </div>
  );
}

// Sends a file to /admin/upload and puts the address of the stored file into the field.
const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,application/pdf";
const DOCUMENT_ACCEPT =
  ".doc,.docx,.pdf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function UploadButton({
  onUploaded,
  accept,
}: {
  onUploaded: (url: string) => void;
  accept: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setBusy(true);
          setError("");
          const body = new FormData();
          body.set("file", file);
          const response = await fetch("/admin/upload", {
            method: "POST",
            body,
          }).catch(() => null);
          const result = response?.ok
            ? ((await response.json()) as { url: string })
            : null;
          setBusy(false);
          if (result) onUploaded(result.url);
          else
            setError((response && (await response.text())) || "Yüklenemedi.");
        }}
      />
      <IconButton
        label="Dosya yükle"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Upload className="size-4" />
        )}
      </IconButton>
      {error && (
        <span className="self-center text-xs font-semibold text-brand">
          {error}
        </span>
      )}
    </>
  );
}
