import { Image, type ImageProps } from "react-native";
import { server } from "./server";
import { token } from "./api";

/** A photo kept by the backend, which only gives photos to signed-in people. `path` is such as /jobs/4/photos/9. */
export function BackendImage({ path, ...rest }: Omit<ImageProps, "source"> & { path: string }) {
  return <Image source={{ uri: server.get() + path, headers: { Authorization: `Bearer ${token.get() ?? ""}` } }} {...rest} />;
}
