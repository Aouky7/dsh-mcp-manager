// Workbench clients can be on a different OS than the DSH host. Validate the
// portable syntax here, then check the host's own format before any spawn.
export function isWindowsAbsoluteCwd(path) {
  return /^[A-Za-z]:[\\/]/.test(path)
    || /^(?:\\\\|\/\/)[^\\/]+[\\/][^\\/]+(?:[\\/]|$)/.test(path)
}

export function isPortableAbsoluteCwd(path) {
  return path.startsWith('/') || isWindowsAbsoluteCwd(path)
}
