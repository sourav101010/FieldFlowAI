import { File } from "expo-file-system";

/** A file on the phone, in the form that a multipart upload takes. */
export const filePart = async (uri: string): Promise<Blob> => new File(uri) as unknown as Blob;
