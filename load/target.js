export function target() {
  const origin = __ENV.PROOF_ORIGIN;
  if (!origin || !/^https?:\/\/[^/?#@]+$/.test(origin) || __ENV.PROOF_TARGET_APPROVED !== origin) {
    throw new Error("Set PROOF_ORIGIN and PROOF_TARGET_APPROVED to the same authorized test origin");
  }
  return origin;
}

export function path(name) {
  const value = __ENV[name];
  if (!value?.startsWith("/") || value.startsWith("//")) {
    throw new Error(`Set ${name} to a path on the authorized test origin`);
  }
  return value;
}
