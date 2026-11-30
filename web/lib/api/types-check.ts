// Compile-time check that the types catch mistakes before customers do. Never imported; `npm run typecheck` reads it.
import { api } from "./client";

export async function typesCheck() {
  const { data } = await api.GET("/api/menu");
  data?.map((item) => item.name);
  // @ts-expect-error: a path that does not exist on the backend must not compile
  await api.GET("/api/no-such-thing");
}
