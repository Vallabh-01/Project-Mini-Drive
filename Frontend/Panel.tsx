import { useEffect, useState, useRef } from "react";
import {
  Copy,
  Download,
  Folder,
  Move,
  Pencil,
  Share2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { Dialog, Mode } from "./Drive";
import { Badge } from "./Badge";
import {
  api,
  date,
  bytes,
  download,
  problem,
  refresh,
  type Item,
  type Workspace,
} from "./client";

function Preview({ item }: { item: Item }) {
  const [url, setUrl] = useState(""),
    [text, setText] = useState("");
  useEffect(() => {
    let active = true,
      link = "";
    const mime = item.mime || "";
    if (
      !item.trashed &&
      !item.folder &&
      item.bytes < 15000000 &&
      /^(image\/(png|jpeg|gif|webp)|application\/pdf|text\/(plain|markdown|csv))$/.test(
        mime,
      )
    ) {
      api
        .get(download(item), { baseURL: "", responseType: "arraybuffer" })
        .then(({ data }) => {
          if (!active) return;
          if (mime.startsWith("text/"))
            setText(new TextDecoder().decode(data.slice(0, 5000)));
          else {
            link = URL.createObjectURL(new Blob([data], { type: mime }));
            setUrl(link);
          }
        })
        .catch(() => {
          if (active) setText("Preview unavailable");
        });
    }
    return () => {
      active = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [item]);
  return text ? (
    <pre>{text}</pre>
  ) : url ? (
    item.mime === "application/pdf" ? (
      <iframe title="PDF preview" src={url} />
    ) : (
      <img alt={item.name} src={url} />
    )
  ) : null;
}
type Props = {
  dialog: Dialog;
  data: Workspace;
  parent: string | null;
  close: () => void;
  open: (mode: Mode, ...items: Item[]) => void;
  setToast: (s: string) => void;
  run: (fn: () => Promise<unknown>, message: string) => Promise<void>;
};
export default function Panel({
  dialog,
  data,
  parent,
  close,
  open,
  setToast,
  run,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const { mode, items } = dialog,
    [i] = items,
    single = items.length === 1;
  const [link, setLink] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
    setLink("");
    setError("");
  }, [mode]);
  const current = data.shares.filter((s) => s.item === i?.id);
  const go = (mode: Mode) => open(mode, i);
  const path = (folder: Item): string => {
    const ancestor = data.items.find((j) => j.id === folder.parent);
    return (ancestor ? path(ancestor) + " / " : "") + folder.name;
  };
  async function submit(form: FormData) {
    setBusy(true);
    setError("");
    try {
      if (mode === "Share") {
        const { data } = await api.post("/items/" + i.id + "/share", {
          email: form.get("email"),
          days: Number(form.get("days")),
        });
        setLink(data.token ? location.origin + "/api/link/" + data.token : "");
        await refresh();
      } else {
        if (mode === "New folder")
          await api.post("/items", { parent, name: form.get("name") });
        else
          for (const file of items) {
            const endpoint = "/items/" + file.id;
            if (mode === "Delete forever") await api.delete(endpoint);
            else
              await api.patch(endpoint, {
                action: mode === "Move to bin" ? "trash" : mode.toLowerCase(),
                value: form.get("value") || null,
              });
          }
        await refresh();
        setToast(
          mode === "New folder"
            ? "Folder created"
            : mode === "Delete forever"
              ? "Deleted permanently"
              : "Changes saved",
        );
        close();
      }
    } catch (e) {
      setError(problem(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="panel">
        <div className="flex items-center justify-between">
          <h2>{mode}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {single && (
          <div className="identity">
            {i.folder ? <Folder /> : <Badge item={i} />}
            <b>{i.name}</b>
          </div>
        )}
        {items.length > 1 && <p>{items.length} files selected</p>}
        {mode === "Details" ? (
          <>
            <Preview item={i} />
            <p>
              {i.folder ? "Folder" : bytes(i.bytes)} · Modified{" "}
              {date(i.modified)}
            </p>
            <div className="buttons">
              {!i.trashed && !i.folder && (
                <a href={download(i)} download={i.name} className="primary">
                  <Download />
                  Download
                </a>
              )}
              {i.trashed ? (
                <>
                  <button
                    className="outline"
                    onClick={() =>
                      run(
                        () =>
                          api.patch("/items/" + i.id, { action: "restore" }),
                        "Restored",
                      )
                    }
                  >
                    Restore
                  </button>
                  <button
                    className="danger"
                    onClick={() => go("Delete forever")}
                  >
                    Delete forever
                  </button>
                </>
              ) : (
                !i.sender && (
                  <>
                    {!i.folder && (
                      <button className="outline" onClick={() => go("Share")}>
                        <Share2 />
                        Share
                      </button>
                    )}
                    <button onClick={() => go("Rename")}>
                      <Pencil />
                      Rename
                    </button>
                    <button onClick={() => go("Move")}>
                      <Move />
                      Move
                    </button>
                    <button
                      onClick={() =>
                        run(
                          () =>
                            api.patch("/items/" + i.id, { action: "favorite" }),
                          "Starred list updated",
                        )
                      }
                    >
                      <Star />
                      {i.favorite ? "Unstar" : "Star"}
                    </button>
                    <button
                      className="danger"
                      onClick={() => go("Move to bin")}
                    >
                      <Trash2 />
                      Move to bin
                    </button>
                  </>
                )
              )}
            </div>
          </>
        ) : (
          <form
            key={mode}
            onSubmit={(e) => {
              e.preventDefault();
              submit(new FormData(e.currentTarget));
            }}
          >
            {mode === "Share" ? (
              <>
                <label>
                  Share with a registered account
                  <input
                    name="email"
                    type="email"
                    placeholder="Leave blank for a download link"
                  />
                </label>
                <label>
                  Access expires in
                  <select name="days" defaultValue="7">
                    <option value="1">1 day</option>
                    <option value="7">7 days</option>
                    <option value="30">30 days</option>
                  </select>
                </label>
                <p>
                  Anyone with a download link can access the file until expiry
                  or revocation. Copy it before closing.
                </p>
                {link && (
                  <div className="flex gap-2">
                    <input
                      readOnly
                      aria-label="Download link"
                      value={link}
                      onFocus={(e) => e.target.select()}
                    />
                    <button
                      type="button"
                      aria-label="Copy link"
                      onClick={() =>
                        navigator.clipboard.writeText(link).then(
                          () => setError("Link copied"),
                          () =>
                            setError("Select the link and copy it manually"),
                        )
                      }
                    >
                      <Copy />
                    </button>
                  </div>
                )}
                {current.map((s) => (
                  <div
                    className="flex items-center justify-between gap-3"
                    key={s.id}
                  >
                    <p>
                      {s.email || "Download link"} · {date(s.expires)}
                    </p>
                    <button
                      type="button"
                      className="danger"
                      onClick={async () => {
                        try {
                          await api.delete("/shares/" + s.id);
                          setLink("");
                          await refresh();
                        } catch (e) {
                          setError(problem(e));
                        }
                      }}
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </>
            ) : mode === "Move" ? (
              <label>
                Destination
                <select name="value" defaultValue={i.parent || ""}>
                  <option value="">My drive</option>
                  {data.items
                    .filter((x) => x.folder && !x.trashed && x.id !== i.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {path(x)}
                      </option>
                    ))}
                </select>
              </label>
            ) : mode === "Move to bin" ? (
              <p>
                Sharing access will be revoked. You can restore the items later.
              </p>
            ) : mode === "Delete forever" ? (
              <p>
                This permanently deletes the selected files or folders and
                cannot be undone.
              </p>
            ) : (
              <label>
                Name
                <input
                  autoFocus
                  required
                  maxLength={160}
                  defaultValue={i?.name || ""}
                  name={mode === "New folder" ? "name" : "value"}
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {mode === "New folder"
                ? "Create folder"
                : mode === "Share"
                  ? "Grant access"
                  : mode}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}
