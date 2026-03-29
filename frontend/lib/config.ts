export function getBackendUrl() {
  if (process.env.NEXT_PUBLIC_BACKEND_URL) return process.env.NEXT_PUBLIC_BACKEND_URL;
  if (typeof window !== "undefined") return `http://${window.location.hostname}:8000`;
  return "http://localhost:8000";
}

export function getSignalingUrl() {
  if (process.env.NEXT_PUBLIC_SIGNALING_URL) return process.env.NEXT_PUBLIC_SIGNALING_URL;
  if (typeof window !== "undefined") return `ws://${window.location.hostname}:8000`;
  return "ws://localhost:8000";
}

export function getBackendWsUrl() {
  if (process.env.NEXT_PUBLIC_BACKEND_WS_URL) return process.env.NEXT_PUBLIC_BACKEND_WS_URL;
  if (typeof window !== "undefined") return `ws://${window.location.hostname}:8000`;
  return "ws://localhost:8000";
}
