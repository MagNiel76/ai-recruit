export function isBetaInviteRequired() {
  const raw = process.env.BETA_INVITE_REQUIRED?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV === "production";
}
