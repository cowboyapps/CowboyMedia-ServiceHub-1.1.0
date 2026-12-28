export const APP_VERSION = "11.2";

export function versionAnchor(version: string): string {
  return `version-${version.replace(/\./g, "-")}`;
}
