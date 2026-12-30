import { useEffect, useRef, useState } from "react";
import { api, type Photo } from "./api";
import { useAction } from "./hooks";
import { useI18n, type TextKey } from "./i18n";
import { ConfirmButton, Problem } from "./ui";

export const MAX_PHOTOS = 5;
const LONGEST_SIDE = 1600;

const PICTURE_SIDE = 480;

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", 0.85));
}

/** The middle of a photo as a small square, for a profile picture. */
export async function square(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(side, PICTURE_SIDE);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  // Faces are usually above the middle of a standing photo.
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 3, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return toJpeg(canvas);
}

/** Phone photos are several MB. This makes them small, and drops hidden data such as where they were taken. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // see-through PNGs would otherwise turn black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return toJpeg(canvas);
}

function useObjectUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => { URL.revokeObjectURL(made); setUrl(undefined); };
  }, [blob]);
  return url;
}

export function AddButton({ room, disabled, onAdd }: { room: number; disabled?: boolean; onAdd: (photos: Blob[]) => void }) {
  const { t } = useI18n();
  const [problem, setProblem] = useState<TextKey | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function pick(files: File[]) {
    setBusy(true);
    const results = await Promise.allSettled(files.slice(0, room).map(shrink));
    setBusy(false);
    setProblem(results.some((r) => r.status === "rejected") ? "photo_unreadable" : null);
    onAdd(results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
  }
  return (
    <>
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label={t("add_photos")} disabled={room <= 0}
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; pick(files); }} />
      <button type="button" className="btn small" disabled={room <= 0 || disabled || busy}
        onClick={() => input.current!.click()}>{t("add_photos")}</button>
      {problem && <p className="problem" role="alert">{t(problem)}</p>}
    </>
  );
}

function Preview({ photo, label }: { photo: Blob; label: string }) {
  return <img src={useObjectUrl(photo)} alt={label} />;
}

/** Chooses photos before the job exists; the form uploads them once it does. */
export function PhotoPicker({ photos, change }: { photos: Blob[]; change: (photos: Blob[]) => void }) {
  const { t, num } = useI18n();
  return (
    <div className="field">
      <span className="label">{t("photos_optional")}</span>
      <p className="hint">{t("photos_hint", { n: num(MAX_PHOTOS) })}</p>
      {photos.length > 0 && (
        <ul className="photos">
          {photos.map((p, i) => (
            <li key={i}>
              <span className="photo"><Preview photo={p} label={t("photo_n", { n: num(i + 1) })} /></span>
              <button type="button" className="btn small" aria-label={t("remove_photo", { n: num(i + 1) })}
                onClick={() => change(photos.filter((x) => x !== p))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <div><AddButton room={MAX_PHOTOS - photos.length} onAdd={(more) => change([...photos, ...more])} /></div>
    </div>
  );
}

/** The backend only gives photos to signed-in people, so they are fetched rather than linked. */
function usePhoto(path: string) {
  const [blob, setBlob] = useState<Blob>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    api.photo(path).then((b) => current && setBlob(b), () => current && setFailed(true));
    return () => { current = false; };
  }, [path]);
  return { url: useObjectUrl(blob), failed };
}

export function Thumb({ path, label }: { path: string; label: string }) {
  const { t } = useI18n();
  const { url, failed } = usePhoto(path);
  if (failed) return <span className="quiet">{t("photo_failed")}</span>;
  return url ? <img src={url} alt={label} /> : null;
}

/** `base` is where the photos live, such as /jobs/4/photos. `remove` adds a button under each one. */
export function Gallery({ base, photos, remove }: {
  base: string; photos: Photo[]; remove?: (id: number) => Promise<unknown>;
}) {
  const { t, num } = useI18n();
  return (
    <ul className="photos">
      {photos.map((p, i) => (
        <li key={p.id}>
          <Zoomable path={`${base}/${p.id}`} label={p.caption ?? t("photo_n", { n: num(i + 1) })} />
          {p.caption && <span className="caption">{p.caption}</span>}
          {remove && (
            <ConfirmButton className="btn small" label={t("remove_photo", { n: num(i + 1) })} text="×" onConfirm={() => remove(p.id)} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function Zoomable({ path, label }: { path: string; label: string }) {
  const { t } = useI18n();
  const { url, failed } = usePhoto(path);
  const dialog = useRef<HTMLDialogElement>(null);
  if (failed) return <span className="photo quiet">{t("photo_failed")}</span>;
  return (
    <>
      <button type="button" className="photo" onClick={() => dialog.current!.showModal()} disabled={!url} aria-label={label}>
        {url && <img src={url} alt="" />}
      </button>
      <dialog ref={dialog} className="zoom" aria-label={label} onClick={() => dialog.current!.close()}>
        {url && <img src={url} alt={label} />}
        <button type="button" className="btn small">{t("close")}</button>
      </dialog>
    </>
  );
}

/** Photos on a job page, with adding and removing for the person who posted it. */
export function JobPhotos({ jobId, photos, canAdd, canRemove, reload }: {
  jobId: number; photos: Photo[]; canAdd: boolean; canRemove: boolean; reload: () => Promise<void>;
}) {
  const { t } = useI18n();
  const { busy, error, run } = useAction();
  if (!photos.length && !canAdd) return null;
  return (
    <section className="panel">
      <h2>{t("photos")}</h2>
      {photos.length > 0 && (
        <Gallery base={`/jobs/${jobId}/photos`} photos={photos}
          remove={canRemove ? (id) => api.removePhoto(jobId, id).finally(reload) : undefined} />
      )}
      {canAdd && (
        <div>
          <AddButton room={MAX_PHOTOS - photos.length} disabled={busy} onAdd={(more) => run(async () => {
            try { for (const p of more) await api.addPhoto(jobId, p); } finally { await reload(); }
          })} />
        </div>
      )}
      <Problem error={error} />
    </section>
  );
}
