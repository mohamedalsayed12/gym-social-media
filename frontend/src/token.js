export function userIdFromToken(token) {
  if (!token) return null;
  try {
    const segment = token.split(".")[1];
    if (!segment) return null;
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    const id = Number(payload.sub ?? payload.user_id);
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}
