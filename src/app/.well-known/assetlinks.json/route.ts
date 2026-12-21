import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    [
      {
        relation: [
          "delegate_permission/common.handle_all_urls",
          "delegate_permission/common.get_login_creds",
        ],
        target: {
          namespace: "android_app",
          package_name: "com.polka.app",
          sha256_cert_fingerprints: [
            "07:31:47:DC:38:63:BC:82:15:C6:1C:52:5E:7B:89:B7:AC:4B:E7:5F:CA:F4:1B:58:AE:09:EA:82:4E:B6:A6:7B",
          ],
        },
      },
    ],
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
