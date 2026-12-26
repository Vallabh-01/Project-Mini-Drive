import { useState, useRef, useEffect } from "react";
import {
  FolderClosed,
  Clock3,
  Users,
  Star,
  Trash2,
  Activity,
  Settings2,
  Menu,
  X,
  Search,
  Moon,
  Sun,
  Upload,
  FolderPlus,
  ChevronRight,
  LayoutGrid,
  List,
  MoreHorizontal,
  Download,
  Share2,
  HardDrive,
  RotateCcw,
  Check,
  LogOut,
  CloudUpload,
} from "lucide-react";
import {
  api,
  bytes,
  client,
  date,
  download,
  problem,
  refresh,
  type Item,
  type Workspace,
} from "./client";
import { Brand } from "./Brand";
import Panel from "./Panel";
import { Badge } from "./Badge";
const sections = [
  ["My drive", FolderClosed],
  ["Recent", Clock3],
  ["Shared with me", Users],
  ["Starred", Star],
  ["Recycle bin", Trash2],
  ["Activity", Activity],
  ["Settings", Settings2],
] as const;
type Section = (typeof sections)[number][0];
export type Mode =
  | "Details"
  | "New folder"
  | "Rename"
  | "Move"
  | "Share"
  | "Delete forever"
  | "Move to bin";
export type Dialog = { mode: Mode; items: Item[] };
export default function Drive({ data }: { data: Workspace }) {
  const { user, items, events, shares, inbox } = data;
  const [recovery, setRecovery] = useState(""),
    [filter, setFilter] = useState("");
  const [section, setSection] = useState<Section>("My drive"),
    [parent, setParent] = useState<string | null>(null);
  const [search, setSearch] = useState(""),
    [sort, setSort] = useState("Modified"),
    [grid, setGrid] = useState(false);
  const [nav, setNav] = useState(false),
    [dark, setDark] = useState(localStorage.theme === "dark");
  const [dialog, setDialog] = useState<Dialog | null>(null),
    [selected, setSelected] = useState<string[]>([]);
  const [toast, setToast] = useState(""),
    [progress, setProgress] = useState(""),
    [drag, setDrag] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    input = useRef<HTMLInputElement>(null);
  const home = section === "My drive",
    bin = section === "Recycle bin",
    shared = section === "Shared with me";
  const listing = !["Activity", "Settings"].includes(section);
  const used = items.reduce((sum, i) => sum + i.bytes, 0),
    quota = (used / user.quota) * 100;
  const initials = user.name
    .split(/\s+/)
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const childCounts = new Map<string, number>();
  for (const i of items)
    if (i.parent && !i.trashed)
      childCounts.set(i.parent, (childCounts.get(i.parent) || 0) + 1);
  const group = items.filter((x) => x.folder && !x.trashed);
  const crumbs: Item[] = [];
  for (let key = parent; key;) {
    let folder = group.find((x) => x.id === key);
    if (!folder) break;
    crumbs.unshift(folder);
    key = folder.parent || null;
  }
  const query = search.trim().toLowerCase();
  const visible = (shared ? inbox : items)
    .filter(
      (i) =>
        (shared ||
          (bin
            ? !!i.trashed
            : !i.trashed &&
              (home
                ? !!query || i.parent === parent
                : section === "Starred"
                  ? i.favorite
                  : !i.folder))) &&
        i.name.toLowerCase().includes(query),
    )
    .sort((a, b) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : sort === "Size"
          ? b.bytes - a.bytes
          : Date.parse(b.trashed || b.modified) -
            Date.parse(a.trashed || a.modified),
    );
  const folders = visible.filter((i) => i.folder),
    files = visible.filter((i) => !i.folder),
    chosen = files.filter((i) => selected.includes(i.id));
  function go(next: Section, folder: string | null = null) {
    setFilter("");
    setRecovery("");
    setSection(next);
    setParent(folder);
    setSearch("");
    setSelected([]);
    setNav(false);
    setDialog(null);
  }
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setNav(false);
        setSelected([]);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "k" && input.current) {
        e.preventDefault();
        input.current.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function open(mode: Mode, ...items: Item[]) {
    setDialog({ mode, items });
  }
  async function run(fn: () => Promise<unknown>, message: string) {
    try {
      await fn();
      setToast(message);
      setSelected([]);
      setDialog(null);
      await refresh();
    } catch (err) {
      setToast(problem(err));
      await refresh();
    }
  }
  const act = (i: Item, action: string) =>
    api.patch("/items/" + i.id, { action });
  async function upload(list: File[]) {
    if (!list.length || progress || !home) return;
    const errors: string[] = [];
    for (const [n, f] of list.entries()) {
      const label = n + 1 + "/" + list.length + " · " + f.name + " · ";
      const form = new FormData();
      form.append("file", f);
      if (parent) form.append("parent", parent);
      setProgress(label + "0%");
      try {
        if (f.size > 52428800) throw Error("Maximum file size is 50 MB");
        await api.post("/items", form, {
          onUploadProgress: (p) =>
            setProgress(label + Math.round((p.progress || 0) * 100) + "%"),
        });
      } catch (e) {
        errors.push(f.name + " — " + problem(e));
      }
    }
    setProgress("");
    setToast(
      errors.length
        ? errors.length + " failed. " + errors[0]
        : "Upload complete",
    );
    await refresh();
  }
  function actions(i: Item) {
    return (
      <div className="actions">
        {!shared && !bin && (
          <button
            aria-label={i.favorite ? "Unstar" : "Star"}
            className={i.favorite ? "gold" : ""}
            onClick={() =>
              run(
                () => act(i, "favorite"),
                i.favorite ? "Removed from Starred" : "Added to Starred",
              )
            }
          >
            <Star fill={i.favorite ? "currentColor" : "none"} />
          </button>
        )}
        {bin ? (
          <button
            aria-label="Restore"
            onClick={() => run(() => act(i, "restore"), "Item restored")}
          >
            <RotateCcw />
          </button>
        ) : (
          <a aria-label="Download" href={download(i)} download={i.name}>
            <Download />
          </a>
        )}
        {!shared && !bin && (
          <button aria-label="Share" onClick={() => open("Share", i)}>
            <Share2 />
          </button>
        )}
        <button
          aria-label={"Details for " + i.name}
          onClick={() => open("Details", i)}
        >
          <MoreHorizontal />
        </button>
      </div>
    );
  }
  const logout = async () => {
    try {
      await api.post("/logout");
      client.setQueryData(["workspace"], null);
    } catch (e) {
      setToast(problem(e));
    }
  };
  return (
    <div className={"workspace " + (dark ? "dark" : "")}>
      {nav && (
        <button
          aria-label="Close menu"
          className="shade"
          onClick={() => setNav(false)}
        />
      )}
      <aside className={nav ? "show" : ""}>
        <Brand />
        <div className="eyebrow">Workspace</div>
        {sections.map(([title, Icon], n) => (
          <div key={title}>
            {n === 5 && <div className="eyebrow second">Manage</div>}
            <button
              className={"nav " + (section === title ? "active" : "")}
              onClick={() => go(title)}
            >
              <Icon />
              {title}
              {title === "Starred" && (
                <small>
                  {items.filter((i) => i.favorite && !i.trashed).length}
                </small>
              )}
            </button>
          </div>
        ))}
        <div className="storage">
          <div className="flex items-center gap-2">
            <HardDrive />
            Storage
          </div>
          <progress value={quota} max="100" />
          <p>
            {bytes(used)} of {bytes(user.quota)} used
          </p>
        </div>
        <button className="nav logout" onClick={logout}>
          <LogOut />
          Sign out
        </button>
      </aside>
      <main
        className="content"
        onDragOver={(e) => {
          e.preventDefault();
          if (home) setDrag(true);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          upload(Array.from(e.dataTransfer.files));
        }}
      >
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => setNav(true)}
          >
            <Menu />
          </button>
          {listing && (
            <div className="search">
              <Search />
              <input
                ref={input}
                type="search"
                aria-label="Search files"
                placeholder="Search files and folders"
                value={search}
                onChange={(e) => {
                  setSelected([]);
                  setSearch(e.target.value);
                }}
              />
              <kbd>Ctrl K</kbd>
            </div>
          )}
          <button
            className="theme"
            aria-label="Toggle theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              setDark(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            aria-label="Account settings"
            className="profile"
            onClick={() => go("Settings")}
          >
            <span>{initials}</span>
            <b>{user.name}</b>
          </button>
        </header>
        <div className="body">
          <div className="heading">
            <div>
              <h1>
                {query ? "Search results" : crumbs.at(-1)?.name || section}
              </h1>
              {parent ? (
                <div className="flex items-center flex-wrap gap-1">
                  <button onClick={() => go("My drive")}>My drive</button>
                  {crumbs.map((c) => (
                    <span className="flex items-center" key={c.id}>
                      <ChevronRight size={14} />
                      <button onClick={() => go("My drive", c.id)}>
                        {c.name}
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p>
                  {home
                    ? "Your files and folders, all in one place."
                    : bin
                      ? "Items here still use storage. Deleted shares stay revoked."
                      : shared
                        ? "Files people have shared with your account."
                        : section === "Activity"
                          ? "The latest 100 changes to your workspace."
                          : section === "Settings"
                            ? "Manage your profile and password."
                            : section === "Starred"
                              ? "Your favorite files and folders."
                              : "Your most recently modified files."}
                </p>
              )}
            </div>
            {home && (
              <div className="flex gap-3">
                <button className="outline" onClick={() => open("New folder")}>
                  <FolderPlus />
                  New folder
                </button>
                <button
                  className="primary"
                  disabled={!!progress}
                  onClick={() => file.current?.click()}
                >
                  <Upload />
                  Upload
                </button>
                <input
                  type="file"
                  ref={file}
                  hidden
                  multiple
                  onChange={(e) => {
                    upload(Array.from(e.target.files || []));
                    e.target.value = "";
                  }}
                />
              </div>
            )}
          </div>
          {listing ? (
            <>
              {folders.length > 0 && (
                <>
                  <h2>
                    Folders <small>{folders.length}</small>
                  </h2>
                  <div className="folders">
                    {folders.map((i, n) => (
                      <div className={"folder color" + (n % 4)} key={i.id}>
                        <button
                          className="folder-main"
                          onClick={() =>
                            bin ? open("Details", i) : go("My drive", i.id)
                          }
                        >
                          <div className="folder-icon" />
                          <b className="truncate">{i.name}</b>
                          <p>
                            {childCounts.get(i.id) === 1
                              ? "1 item"
                              : (childCounts.get(i.id) || 0) + " items"}
                          </p>
                        </button>
                        <button
                          aria-label={"Details for " + i.name}
                          className="more"
                          onClick={() => open("Details", i)}
                        >
                          <MoreHorizontal />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <div className="toolbar">
                {chosen.length ? (
                  <div className="flex flex-wrap gap-2 items-center">
                    <button
                      aria-label="Clear selection"
                      onClick={() => setSelected([])}
                    >
                      <X />
                    </button>
                    {chosen.length} selected
                    {bin ? (
                      <>
                        <button
                          className="link"
                          onClick={() =>
                            run(async () => {
                              for (const i of chosen) await act(i, "restore");
                            }, "Restored")
                          }
                        >
                          Restore
                        </button>
                        <button
                          className="danger"
                          onClick={() => open("Delete forever", ...chosen)}
                        >
                          Delete forever
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="link"
                          onClick={() => open("Move", ...chosen)}
                        >
                          Move
                        </button>
                        <button
                          className="danger"
                          onClick={() => open("Move to bin", ...chosen)}
                        >
                          Move to bin
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <h2>
                    Files <small>{files.length}</small>
                  </h2>
                )}
                <div className="tools">
                  <select
                    aria-label="Sort files"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option>Modified</option>
                    <option>Name</option>
                    <option>Size</option>
                  </select>
                  <div>
                    <button
                      aria-label="List view"
                      className={!grid ? "active" : ""}
                      onClick={() => setGrid(false)}
                    >
                      <List />
                    </button>
                    <button
                      aria-label="Grid view"
                      className={grid ? "active" : ""}
                      onClick={() => setGrid(true)}
                    >
                      <LayoutGrid />
                    </button>
                  </div>
                </div>
              </div>
              {!files.length ? (
                <div className="empty">
                  <CloudUpload />
                  {query
                    ? "No matching files"
                    : home
                      ? "Drop files here or use Upload"
                      : "No files here yet"}
                </div>
              ) : (
                <div className={grid ? "tiles" : "tableview"}>
                  {!grid && (
                    <div className="row labels">
                      <span>
                        {!shared && (
                          <input
                            aria-label="Select all"
                            type="checkbox"
                            checked={chosen.length === files.length}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked ? files.map((i) => i.id) : [],
                              )
                            }
                          />
                        )}
                        Name
                      </span>
                      <span>
                        {shared
                          ? "Shared by"
                          : bin
                            ? "Deleted"
                            : "Last modified"}
                      </span>
                      <span>Size</span>
                      <span />
                    </div>
                  )}
                  {files.map((i) => (
                    <div
                      key={i.id}
                      className={
                        "row " + (selected.includes(i.id) ? "picked" : "")
                      }
                    >
                      <div className="title">
                        {!shared && (
                          <input
                            aria-label={"Select " + i.name}
                            type="checkbox"
                            checked={selected.includes(i.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [...selected, i.id]
                                  : selected.filter((key) => key !== i.id),
                              )
                            }
                          />
                        )}
                        <button
                          onClick={() => open("Details", i)}
                          title={i.name}
                        >
                          <Badge item={i} />
                          <b className="truncate">{i.name}</b>
                          {i.duplicate && (
                            <small title="An identical copy exists in this drive">
                              Copy
                            </small>
                          )}
                          {shares.some((s) => s.item === i.id) && (
                            <Users size={14} />
                          )}
                        </button>
                      </div>
                      <span className="when truncate">
                        {i.sender || date(i.trashed || i.modified)}
                      </span>
                      <span>{bytes(i.bytes)}</span>
                      {actions(i)}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : section === "Activity" ? (
            <>
              <div className="metrics">
                {[
                  ["Storage used", bytes(used)],
                  [
                    "In recycle bin",
                    bytes(
                      items
                        .filter((i) => i.trashed)
                        .reduce((s, i) => s + i.bytes, 0),
                    ),
                  ],
                  [
                    "Files with duplicates",
                    items.filter((i) => i.duplicate).length,
                  ],
                  ["Active shares", shares.length],
                ].map(([label, value]) => (
                  <div key={label} className="box">
                    <p>{label}</p>
                    <h2>{value}</h2>
                  </div>
                ))}
              </div>
              <div className="box">
                <input
                  placeholder="Filter by file, action or request ID"
                  aria-label="Filter activity"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                {!events.some((e) =>
                  [e.request_id, e.label, e.action]
                    .join(" ")
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                ) && <p>No matching activity</p>}
                {events
                  .filter((e) =>
                    [e.request_id, e.label, e.action]
                      .join(" ")
                      .toLowerCase()
                      .includes(filter.toLowerCase()),
                  )
                  .map((e, n) => (
                    <div key={n} className="event">
                      <Activity />
                      <div>
                        <b>{e.action}</b> {e.label}
                        <p>{new Date(e.at).toLocaleString()}</p>
                      </div>
                      <code title="Request ID">{e.request_id}</code>
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <form
              className="box settings"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                run(async () => {
                  await api.patch(
                    "/profile",
                    Object.fromEntries(new FormData(form)),
                  );
                  if (new FormData(form).get("password")) setRecovery("");
                  form.reset();
                }, "Settings saved");
              }}
            >
              <label>
                Display name
                <input
                  name="name"
                  required
                  maxLength={60}
                  defaultValue={user.name}
                />
              </label>
              <label>
                Account email
                <input disabled value={user.email} />
              </label>
              <label>
                Current password
                <input
                  name="current"
                  type="password"
                  autoComplete="current-password"
                />
              </label>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  placeholder="Leave blank to keep current password"
                  autoComplete="new-password"
                />
              </label>
              <button className="primary">
                <Check />
                Save changes
              </button>
              <p>
                Enter your current password above to generate a single-use
                recovery code. Store it privately. A password change or new code
                invalidates the old code.
              </p>
              <button
                className="outline"
                type="button"
                onClick={async (e) => {
                  const form = e.currentTarget.form!;
                  try {
                    const result = await api.post("/recovery-code", {
                      current: new FormData(form).get("current"),
                    });
                    setRecovery(result.data.code);
                  } catch (e) {
                    setToast(problem(e));
                  }
                }}
              >
                Generate recovery code
              </button>
              {recovery && (
                <input
                  aria-label="Recovery code"
                  readOnly
                  value={recovery}
                  onFocus={(e) => e.target.select()}
                />
              )}
            </form>
          )}
        </div>
      </main>
      {dialog && (
        <Panel
          {...{ dialog, data, parent, run, open, setToast }}
          close={() => setDialog(null)}
        />
      )}
      {drag && (
        <div
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            upload(Array.from(e.dataTransfer.files));
          }}
        >
          Drop to upload
        </div>
      )}
      {(progress || toast) && (
        <div className="notice" role="status">
          {progress || toast}
        </div>
      )}
    </div>
  );
}
