import type { NextConfig } from "next";

// Two public addresses open the same project:
//  - TRACK_HOST: client tracking site (CargoPoint). Only the tracking page and its API are reachable here.
//  - OPS_HOST:   staff app (CargoJet Ops Tracker). The client tracker lives on TRACK_HOST instead.
const TRACK_HOST = "track.cargopoint.one";
const OPS_HOST = "ops.cargojet.biz";

const onTrack = [{ type: "host" as const, value: TRACK_HOST }];
const onOps = [{ type: "host" as const, value: OPS_HOST }];

const nextConfig: NextConfig = {
  // keep the CommonJS web-push package out of the bundle, load it with Node's require
  serverExternalPackages: ["web-push"],
  async redirects() {
    return [
      // tracking site: home page and every staff page lead to the tracker
      { source: "/", has: onTrack, destination: "/track", permanent: false },
      { source: "/manager/:path*", has: onTrack, destination: "/track", permanent: false },
      { source: "/specialist/:path*", has: onTrack, destination: "/track", permanent: false },
      { source: "/shipment/:path*", has: onTrack, destination: "/track", permanent: false },
      { source: "/trucks/:path*", has: onTrack, destination: "/track", permanent: false },
      { source: "/api/push/:path*", has: onTrack, destination: "/track", permanent: false },
      // staff site: the client tracker has its own address
      { source: "/track", has: onOps, destination: `https://${TRACK_HOST}/track`, permanent: false },
    ];
  },
};

export default nextConfig;
