export const APP_VERSION = "11.0.0";

export function versionAnchor(version: string): string {
  return `version-${version.replace(/\./g, "-")}`;
}
