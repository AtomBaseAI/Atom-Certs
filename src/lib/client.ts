export function clsx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export class ApiError extends Error {
  status: number;
  retryAfterSec?: number;
  locked?: boolean;
  constructor(status: number, message: string, extra?: { retryAfterSec?: number; locked?: boolean }) {
    super(message);
    this.status = status;
    this.retryAfterSec = extra?.retryAfterSec;
    this.locked = extra?.locked;
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, "Network error — check your connection");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON body
  }
  if (!res.ok) {
    const d = (data ?? {}) as Record<string, unknown>;
    throw new ApiError(
      res.status,
      typeof d.error === "string" ? d.error : `Request failed (${res.status})`,
      {
        retryAfterSec: typeof d.retryAfterSec === "number" ? d.retryAfterSec : undefined,
        locked: d.locked === true,
      }
    );
  }
  return data as T;
}

// XHR helpers for real upload/download progress (fetch cannot report these)
export function xhrJson<T = unknown>(
  method: "POST" | "PUT",
  path: string,
  body: unknown,
  onUpload?: (pct: number) => void,
  onDownload?: (pct: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, path);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.responseType = "text";
    if (onUpload) xhr.upload.onprogress = (e) => e.lengthComputable && onUpload(Math.round((e.loaded / e.total) * 100));
    if (onDownload) xhr.onprogress = (e) => e.lengthComputable && onDownload(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        // ignore
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else
        reject(
          new ApiError(xhr.status, typeof data.error === "string" ? data.error : `Request failed (${xhr.status})`)
        );
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error"));
    xhr.send(JSON.stringify(body));
  });
}

export function xhrDownloadBlob(
  method: "POST" | "GET",
  path: string,
  body: unknown,
  filename: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, path);
    if (body !== undefined) xhr.setRequestHeader("Content-Type", "application/json");
    xhr.responseType = "blob";
    if (onProgress) xhr.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const url = URL.createObjectURL(xhr.response);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        resolve();
      } else {
        reject(new ApiError(xhr.status, `Download failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, "Network error during download"));
    xhr.send(body === undefined ? null : JSON.stringify(body));
  });
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read file"));
    r.readAsText(file);
  });
}

export function mmss(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
