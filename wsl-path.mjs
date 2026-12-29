/** Pure namespace conversion. Drive mounts assume WSL's standard /mnt automount root. */
export function toWslPath(value, distribution) {
  const fail = (reason) => {
    const error = new Error(`Cannot map workspace/path ${JSON.stringify(value)} to WSL distribution ${JSON.stringify(distribution)}: ${reason}.`);
    error.code = "CODEX_WSL_PATH_INVALID";
    throw error;
  };
  if (typeof value !== "string" || !value.trim() || value.includes("\0")) {
    return fail("a non-empty absolute path without NUL is required");
  }
  // Check UNC before POSIX; never turn arbitrary network shares into Linux paths.
  if (/^[\\/]{2}/.test(value)) {
    const match = /^[\\/]{2}(wsl\.localhost|wsl\$)[\\/]([^\\/]+)([\\/].*)?$/i.exec(value);
    if (!match) return fail("network/device UNC paths are not supported; use a local drive or selected-distro WSL UNC path");
    if (typeof distribution !== "string" || match[2].toLowerCase() !== distribution.toLowerCase()) {
      return fail(`cross-distro UNC path names ${JSON.stringify(match[2])}; select that distribution explicitly`);
    }
    return (match[3] ?? "/").replaceAll("\\", "/");
  }
  const drive = /^([a-z]):[\\/](.*)$/is.exec(value);
  if (drive) return `/mnt/${drive[1].toLowerCase()}/${drive[2].replaceAll("\\", "/")}`;
  // Preserve POSIX spelling, including backslashes (valid Linux filename characters).
  if (value.startsWith("/")) return value;
  return fail("relative, drive-relative and Windows root-relative paths are ambiguous");
}

/** Presentation-only read path; never use this to change DSH workspace ownership. */
export function toWslHostPath(value, distribution) {
  const fail = () => {
    const error = new Error("WSL image path cannot be represented safely as a selected-distribution Windows UNC path.");
    error.code = "CODEX_WSL_PATH_INVALID";
    throw error;
  };
  const unsafe = /[\\\\<>:"|?*\x00-\x1f\x7f]/;
  if (typeof distribution !== "string" || !distribution || distribution.includes("/")
    || unsafe.test(distribution) || /[. ]$/.test(distribution)) fail();
  const linuxPath = toWslPath(value, distribution);
  const segments = linuxPath.split("/").filter(Boolean);
  // Fail closed rather than letting Win32 normalize names to another Linux file.
  // Parent traversal is unnecessary for previews and ambiguous across symlinks.
  for (const segment of segments) {
    if (segment === ".." || unsafe.test(segment)
      || (segment !== "." && /[. ]$/.test(segment))
      || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment)) fail();
  }
  return `\\\\wsl.localhost\\${distribution}\\${segments.filter(segment => segment !== ".").join("\\")}`;
}
