import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, type Photo } from "./api";
import { BackendImage } from "./BackendImage";
import { useAction } from "./hooks";
import { useI18n, type TextKey } from "./i18n";
import { C, RADIUS } from "./theme";
import { Btn, ConfirmButton, H2, Hint, Labelled, Notice, Panel, Problem, Row, T } from "./ui";

export const MAX_PHOTOS = 5;
const LONGEST_SIDE = 1600;

/** Phone photos are several MB. This makes them small, and drops hidden data such as where they were taken. */
async function shrink({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<string> {
  const edit = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > LONGEST_SIDE) edit.resize(width >= height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE });
  const image = await edit.renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })).uri;
}

const PICTURE_SIDE = 480;

/** The middle of a photo as a small square, for a profile picture. */
async function square({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<string> {
  const side = Math.min(width, height);
  const edit = ImageManipulator.manipulate(uri);
  // Faces are usually above the middle of a standing photo.
  if (width !== height) edit.crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 3), width: side, height: side });
  if (side > PICTURE_SIDE) edit.resize({ width: PICTURE_SIDE });
  const image = await edit.renderAsync();
  return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })).uri;
}

/** Adds photos from the gallery or straight from the camera. */
export function AddButtons({ room, disabled, label, face, onAdd }: {
  room: number; disabled?: boolean; label?: string; /** one square photo of a person */ face?: boolean; onAdd: (uris: string[]) => void;
}) {
  const { t } = useI18n();
  const [problem, setProblem] = useState<TextKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(open: () => Promise<ImagePicker.ImagePickerResult>) {
    setBusy(true);
    setProblem(null);
    try {
      const picked = await open();
      if (picked.canceled) return;
      const ready: string[] = [];
      for (const photo of picked.assets.slice(0, room)) { // one at a time: several full-size photos can fill the memory
        try { ready.push(await (face ? square : shrink)(photo)); } catch { setProblem("photo_unreadable"); }
      }
      if (ready.length) onAdd(ready);
    } catch { setProblem("photo_unreadable"); } finally { setBusy(false); }
  }
  async function camera() {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync().catch(() => ({ granted: false }));
    if (!granted) return setProblem("camera_denied");
    await add(() => ImagePicker.launchCameraAsync({ mediaTypes: ["images"], ...(face && { allowsEditing: true, aspect: [1, 1], cameraType: ImagePicker.CameraType.front }) }));
  }
  const off = room <= 0 || disabled || busy;
  return (
    <View style={{ gap: 8 }}>
      <Row>
        <Btn small label={label ?? t("add_photos")} disabled={off} onPress={() => add(() => ImagePicker.launchImageLibraryAsync(face ? { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1] } : {
          mediaTypes: ["images"], allowsMultipleSelection: room > 1, selectionLimit: room, orderedSelection: true }))} />
        <Btn small label={t("take_photo")} disabled={off} onPress={camera} />
      </Row>
      {problem && <Notice bad>{t(problem)}</Notice>}
    </View>
  );
}

/** Chooses photos before the job exists; the form uploads them once it does. */
export function PhotoPicker({ photos, change }: { photos: string[]; change: (photos: string[]) => void }) {
  const { t, num } = useI18n();
  return (
    <Labelled label={t("photos_optional")} hint={t("photos_hint", { n: num(MAX_PHOTOS) })}>
      <View style={s.photos}>
        {photos.map((uri, i) => (
          <View key={uri} style={{ gap: 6 }}>
            <Image source={{ uri }} style={s.photo} accessibilityLabel={t("photo_n", { n: num(i + 1) })} />
            <Btn small label="×" name={t("remove_photo", { n: num(i + 1) })} onPress={() => change(photos.filter((p) => p !== uri))} />
          </View>
        ))}
      </View>
      <AddButtons room={MAX_PHOTOS - photos.length} onAdd={(more) => change([...photos, ...more])} />
    </Labelled>
  );
}

/** A photo kept by the backend. `path` is such as /jobs/4/photos/9. */
export function Thumb({ path, label, height }: { path: string; label: string; height: number }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [path]);
  if (failed) return <View style={{ height, alignItems: "center", justifyContent: "center" }}><Hint style={{ textAlign: "center" }}>{t("photo_failed")}</Hint></View>;
  return <BackendImage path={path} onError={() => setFailed(true)} accessibilityLabel={label} style={{ height, width: "100%", backgroundColor: C.ground }} resizeMode="cover" />;
}

/** `base` is where the photos live, such as /jobs/4/photos. `remove` adds a button under each one. */
export function Gallery({ base, photos, remove }: { base: string; photos: Photo[]; remove?: (id: number) => Promise<unknown> }) {
  const { t, num } = useI18n();
  const [open, setOpen] = useState<{ path: string; label: string }>();
  return (
    <View style={s.photos}>
      {photos.map((p, i) => {
        const path = `${base}/${p.id}`, label = p.caption ?? t("photo_n", { n: num(i + 1) });
        return (
          <View key={p.id} style={{ gap: 6, maxWidth: 240 }}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={label} onPress={() => setOpen({ path, label })} style={s.photo}>
              <Thumb path={path} label={label} height={104} />
            </Pressable>
            {p.caption ? <Hint style={{ width: 104 }}>{p.caption}</Hint> : null}
            {remove && <ConfirmButton small label={t("remove_photo", { n: num(i + 1) })} text="×" onConfirm={() => remove(p.id)} />}
          </View>
        );
      })}
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(undefined)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000000f2", padding: 12, gap: 12 }}>
          {open && <BackendImage path={open.path} accessibilityLabel={open.label} resizeMode="contain" style={{ flex: 1 }} />}
          <T color="#fff" style={{ textAlign: "center" }}>{open?.label}</T>
          <Btn label={t("close")} onPress={() => setOpen(undefined)} />
        </SafeAreaView>
      </Modal>
    </View>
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
    <Panel>
      <H2>{t("photos")}</H2>
      {photos.length > 0 && (
        <Gallery base={`/jobs/${jobId}/photos`} photos={photos}
          remove={canRemove ? (id) => api.removePhoto(jobId, id).finally(reload) : undefined} />
      )}
      {canAdd && (
        <AddButtons room={MAX_PHOTOS - photos.length} disabled={busy} onAdd={(more) => run(async () => {
          try { for (const uri of more) await api.addPhoto(jobId, uri); } finally { await reload(); }
        })} />
      )}
      <Problem error={error} />
    </Panel>
  );
}

const s = StyleSheet.create({
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photo: { width: 104, height: 104, borderRadius: RADIUS, borderWidth: 1, borderColor: C.line, overflow: "hidden", backgroundColor: C.ground },
});
