import type { NextRequest } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { requireAssetAccess } from "@/lib/auth";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export async function GET(request: NextRequest) {
  const user = await requireAssetAccess();
  const canManage =
    user.systemRole === "SUPER_ADMIN" ||
    user.assetRole === "ASSET_MANAGER" ||
    user.assetRole === "ADMINISTRATOR";

  const ids = Array.from(
    new Set(
      (request.nextUrl.searchParams.get("ids") ?? "")
        .split(",")
        .map(id => id.trim())
        .filter(Boolean)
    )
  ).slice(0, 100);

  if (ids.length === 0) {
    return new Response("Select at least one asset to print labels.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const employee = canManage
    ? null
    : await prisma.employee.findFirst({
        where: { linkedUserId: user.id },
        select: { id: true },
      });

  const assets = await prisma.asset.findMany({
    where: {
      id: { in: ids },
      ...(canManage
        ? {}
        : {
            archivedAt: null,
            assignments: {
              some: {
                status: "ACTIVE",
                assignedToEmployeeId: employee?.id ?? "__no_employee_link__",
              },
            },
          }),
    },
    select: {
      id: true,
      assetTag: true,
      name: true,
      branch: true,
      location: true,
      category: { select: { name: true } },
    },
    orderBy: { assetTag: "asc" },
  });

  if (assets.length === 0) {
    return new Response("No printable assets were found for this account.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    request.nextUrl.origin;

  const labelMarkup = await Promise.all(
    assets.map(async asset => {
      const svg = await QRCode.toString(
        `${baseUrl}/assets?q=${encodeURIComponent(asset.assetTag)}`,
        {
          type: "svg",
          errorCorrectionLevel: "M",
          margin: 0,
          width: 128,
          color: { dark: "#0b1220", light: "#ffffff" },
        }
      );

      return `
        <article class="label">
          <div class="brand">ORBITDESK <span>ASSET</span></div>
          <div class="label-body">
            <div class="qr">${svg}</div>
            <div class="details">
              <div class="tag">${escapeHtml(asset.assetTag)}</div>
              <div class="name">${escapeHtml(asset.name)}</div>
              <div class="meta">${escapeHtml(asset.category.name)}</div>
              <div class="meta">${escapeHtml(asset.branch ?? "No branch")}</div>
              <div class="meta muted">${escapeHtml(asset.location ?? "Scan for asset record")}</div>
            </div>
          </div>
        </article>`;
    })
  );

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>OrbitDesk Asset Labels</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #0d1524; color: #e8eef7; font-family: "Segoe UI", Arial, sans-serif; }
    .toolbar { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; background: rgba(13, 21, 36, .96); border-bottom: 1px solid #24344c; }
    .toolbar h1 { margin: 0; font-size: 16px; letter-spacing: .04em; }
    .toolbar p { margin: 3px 0 0; color: #8ea3bf; font-size: 12px; }
    .toolbar button { border: 1px solid #c99b4a; border-radius: 8px; background: #c99b4a; color: #101722; padding: 9px 16px; font-weight: 700; cursor: pointer; }
    .sheet { max-width: 1100px; margin: 0 auto; padding: 24px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
    .label { overflow: hidden; border-radius: 10px; background: #fff; color: #0b1220; border: 1px solid #d8dee8; break-inside: avoid; }
    .brand { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; background: #0b1220; color: #f4d49b; font-size: 9px; letter-spacing: .16em; font-weight: 800; }
    .brand span { color: #8ea3bf; font-weight: 600; }
    .label-body { display: flex; gap: 10px; align-items: center; padding: 10px; }
    .qr { flex: 0 0 78px; width: 78px; height: 78px; }
    .qr svg { display: block; width: 100%; height: 100%; }
    .details { min-width: 0; }
    .tag { font-size: 15px; font-weight: 800; letter-spacing: .02em; overflow-wrap: anywhere; }
    .name { margin-top: 2px; font-size: 11px; font-weight: 650; line-height: 1.25; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .meta { margin-top: 2px; font-size: 9px; color: #475569; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .meta.muted { color: #94a3b8; }
    @media (max-width: 800px) { .sheet { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 14px; } }
    @media print {
      :root { color-scheme: light; }
      body { background: #fff; color: #000; }
      .toolbar { display: none; }
      .sheet { max-width: none; padding: 0; gap: 7mm; grid-template-columns: repeat(3, 1fr); }
      .label { border: 1px solid #9aa3af; border-radius: 0; }
      @page { size: A4; margin: 10mm; }
    }
  </style>
</head>
<body>
  <header class="toolbar">
    <div>
      <h1>Asset QR Labels</h1>
      <p>${assets.length} label${assets.length === 1 ? "" : "s"} ready. Use Print and choose your label sheet settings.</p>
    </div>
    <button type="button" onclick="window.print()">Print labels</button>
  </header>
  <main class="sheet">${labelMarkup.join("")}</main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
