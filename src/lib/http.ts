import { NextResponse } from "next/server";

/**
 * A redirect to a path on the host the browser is already on.
 *
 * The Location stays relative on purpose. Behind Netlify, `request.url` can
 * name the deploy's own address (`<deploy>--site.netlify.app`) rather than the
 * domain the visitor typed, so an absolute URL built from it sends them to a
 * host where the cookie this route just set does not exist, and they land on
 * the login screen. A relative Location always resolves against the address
 * in their bar.
 */
export function redirectHere(path: string, status = 307) {
  return new NextResponse(null, { status, headers: { Location: path } });
}
