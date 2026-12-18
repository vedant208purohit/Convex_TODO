import { describe, it, expect, afterEach } from "vitest";
import { classifyHostname, resolveServerDeploymentEnvironment } from "./domainConfig";
import { getCanonicalStorefrontUrl } from "./storefrontUrl";

describe("Phase 5 — pos-default Environment Detection & QR Storefront URLs", () => {
  const prevWindow = (globalThis as any).window;

  afterEach(() => {
    (globalThis as any).window = prevWindow;
  });

  it("1. Classifies localhost, dev, preview, and production hostnames accurately", () => {
    expect(classifyHostname("localhost:3000")).toBe("localhost");
    expect(classifyHostname("dev-app.get-prest.com")).toBe("development");
    expect(classifyHostname("my-branch.pages.dev")).toBe("development");
    expect(classifyHostname("pos-default.workers.dev")).toBe("development");
    expect(classifyHostname("preview-123.get-prest.com")).toBe("development");
    expect(classifyHostname("app.get-prest.com")).toBe("production");
  });

  it("2. resolveServerDeploymentEnvironment never infers prod from missing env vars", () => {
    const devReq = new Request("https://dev-app.get-prest.com/api/auth/resolve-store", {
      headers: { host: "dev-app.get-prest.com" },
    });
    expect(resolveServerDeploymentEnvironment(devReq)).toBe("dev");

    const previewReq = new Request("https://pr-42.pages.dev/api/auth/resolve-store", {
      headers: { "x-forwarded-host": "pr-42.pages.dev" },
    });
    expect(resolveServerDeploymentEnvironment(previewReq)).toBe("dev");

    const localReq = new Request("http://localhost:3000/api/auth/resolve-store", {
      headers: { host: "localhost:3000" },
    });
    expect(resolveServerDeploymentEnvironment(localReq)).toBe("dev");

    const prodReq = new Request("https://app.get-prest.com/api/auth/resolve-store", {
      headers: { host: "app.get-prest.com" },
    });
    expect(resolveServerDeploymentEnvironment(prodReq)).toBe("prod");
  });

  it("3. Generates Dev QR URLs on Dev/Preview hosts and Prod QR URLs on Production hosts", () => {
    (globalThis as any).window = {
      location: { hostname: "dev-app.get-prest.com", port: "", protocol: "https:", host: "dev-app.get-prest.com" },
    };
    const devQr = getCanonicalStorefrontUrl({ slug: "gts", path: "/store", params: { tableId: "t1" } });
    expect(devQr).toBe("https://gts.dev-pos-user.get-prest.com/store?tableId=t1");

    (globalThis as any).window = {
      location: { hostname: "pr-99.pages.dev", port: "", protocol: "https:", host: "pr-99.pages.dev" },
    };
    const previewQr = getCanonicalStorefrontUrl({ slug: "gts", path: "/store", params: { tableId: "t1" } });
    expect(previewQr).toBe("https://gts.dev-pos-user.get-prest.com/store?tableId=t1");

    (globalThis as any).window = {
      location: { hostname: "app.get-prest.com", port: "", protocol: "https:", host: "app.get-prest.com" },
    };
    const prodQr = getCanonicalStorefrontUrl({ slug: "gts", path: "/store", params: { tableId: "t1" } });
    expect(prodQr).toBe("https://gts.ui.get-prest.com/store?tableId=t1");
  });
});
