import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useAction } from "./hooks";
import { useI18n } from "./i18n";
import { ConfirmButton, Problem } from "./ui";
export const MAX_PHOTOS = 5;
const LONGEST_SIDE = 1600;
const PICTURE_SIDE = 480;
function toJpeg(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", 0.85));
}
/** The middle of a photo as a small square, for a profile picture. */
export async function square(file) {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(side, PICTURE_SIDE);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    // Faces are usually above the middle of a standing photo.
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 3, side, side, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return toJpeg(canvas);
}
/** Phone photos are several MB. This makes them small, and drops hidden data such as where they were taken. */
async function shrink(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // see-through PNGs would otherwise turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return toJpeg(canvas);
}
function useObjectUrl(blob) {
    const [url, setUrl] = useState();
    useEffect(() => {
        if (!blob)
            return;
        const made = URL.createObjectURL(blob);
        setUrl(made);
        return () => { URL.revokeObjectURL(made); setUrl(undefined); };
    }, [blob]);
    return url;
}
export function AddButton({ room, disabled, onAdd }) {
    const { t } = useI18n();
    const [problem, setProblem] = useState(null);
    const [busy, setBusy] = useState(false);
    const input = useRef(null);
    async function pick(files) {
        setBusy(true);
        const results = await Promise.allSettled(files.slice(0, room).map(shrink));
        setBusy(false);
        setProblem(results.some((r) => r.status === "rejected") ? "photo_unreadable" : null);
        onAdd(results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
    }
    return (_jsxs(_Fragment, { children: [_jsx("input", { ref: input, type: "file", accept: "image/*", multiple: true, hidden: true, "aria-label": t("add_photos"), disabled: room <= 0, onChange: (e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; pick(files); } }), _jsx("button", { type: "button", className: "btn small", disabled: room <= 0 || disabled || busy, onClick: () => input.current.click(), children: t("add_photos") }), problem && _jsx("p", { className: "problem", role: "alert", children: t(problem) })] }));
}
function Preview({ photo, label }) {
    return _jsx("img", { src: useObjectUrl(photo), alt: label });
}
/** Chooses photos before the job exists; the form uploads them once it does. */
export function PhotoPicker({ photos, change }) {
    const { t, num } = useI18n();
    return (_jsxs("div", { className: "field", children: [_jsx("span", { className: "label", children: t("photos_optional") }), _jsx("p", { className: "hint", children: t("photos_hint", { n: num(MAX_PHOTOS) }) }), photos.length > 0 && (_jsx("ul", { className: "photos", children: photos.map((p, i) => (_jsxs("li", { children: [_jsx("span", { className: "photo", children: _jsx(Preview, { photo: p, label: t("photo_n", { n: num(i + 1) }) }) }), _jsx("button", { type: "button", className: "btn small", "aria-label": t("remove_photo", { n: num(i + 1) }), onClick: () => change(photos.filter((x) => x !== p)), children: "\u00D7" })] }, i))) })), _jsx("div", { children: _jsx(AddButton, { room: MAX_PHOTOS - photos.length, onAdd: (more) => change([...photos, ...more]) }) })] }));
}
/** The backend only gives photos to signed-in people, so they are fetched rather than linked. */
function usePhoto(path) {
    const [blob, setBlob] = useState();
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let current = true;
        setFailed(false);
        api.photo(path).then((b) => current && setBlob(b), () => current && setFailed(true));
        return () => { current = false; };
    }, [path]);
    return { url: useObjectUrl(blob), failed };
}
export function Thumb({ path, label }) {
    const { t } = useI18n();
    const { url, failed } = usePhoto(path);
    if (failed)
        return _jsx("span", { className: "quiet", children: t("photo_failed") });
    return url ? _jsx("img", { src: url, alt: label }) : null;
}
/** `base` is where the photos live, such as /jobs/4/photos. `remove` adds a button under each one. */
export function Gallery({ base, photos, remove }) {
    const { t, num } = useI18n();
    return (_jsx("ul", { className: "photos", children: photos.map((p, i) => (_jsxs("li", { children: [_jsx(Zoomable, { path: `${base}/${p.id}`, label: p.caption ?? t("photo_n", { n: num(i + 1) }) }), p.caption && _jsx("span", { className: "caption", children: p.caption }), remove && (_jsx(ConfirmButton, { className: "btn small", label: t("remove_photo", { n: num(i + 1) }), text: "\u00D7", onConfirm: () => remove(p.id) }))] }, p.id))) }));
}
export function Zoomable({ path, label }) {
    const { t } = useI18n();
    const { url, failed } = usePhoto(path);
    const dialog = useRef(null);
    if (failed)
        return _jsx("span", { className: "photo quiet", children: t("photo_failed") });
    return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "photo", onClick: () => dialog.current.showModal(), disabled: !url, "aria-label": label, children: url && _jsx("img", { src: url, alt: "" }) }), _jsxs("dialog", { ref: dialog, className: "zoom", "aria-label": label, onClick: () => dialog.current.close(), children: [url && _jsx("img", { src: url, alt: label }), _jsx("button", { type: "button", className: "btn small", children: t("close") })] })] }));
}
/** Photos on a job page, with adding and removing for the person who posted it. */
export function JobPhotos({ jobId, photos, canAdd, canRemove, reload }) {
    const { t } = useI18n();
    const { busy, error, run } = useAction();
    if (!photos.length && !canAdd)
        return null;
    return (_jsxs("section", { className: "panel", children: [_jsx("h2", { children: t("photos") }), photos.length > 0 && (_jsx(Gallery, { base: `/jobs/${jobId}/photos`, photos: photos, remove: canRemove ? (id) => api.removePhoto(jobId, id).finally(reload) : undefined })), canAdd && (_jsx("div", { children: _jsx(AddButton, { room: MAX_PHOTOS - photos.length, disabled: busy, onAdd: (more) => run(async () => {
                        try {
                            for (const p of more)
                                await api.addPhoto(jobId, p);
                        }
                        finally {
                            await reload();
                        }
                    }) }) })), _jsx(Problem, { error: error })] }));
}
