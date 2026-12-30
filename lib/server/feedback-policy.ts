export function isFeedbackEnabled() {
  return process.env.FEEDBACK_ENABLED?.trim().toLowerCase() !== "false";
}
