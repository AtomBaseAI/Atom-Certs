import "server-only";
import QRCode from "qrcode";

// Server-side QR PNG for the HTML renderer (designer + previews + public verify).
export async function qrPngResponse(data: string, dark: string): Promise<Response> {
  if (!data || data.length > 512 || !/^#[0-9a-fA-F]{6}$/.test(dark)) {
    return new Response("Bad request", { status: 400 });
  }
  const png = await QRCode.toBuffer(data, {
    margin: 1,
    width: 480,
    errorCorrectionLevel: "M",
    color: { dark, light: "#00000000" },
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
