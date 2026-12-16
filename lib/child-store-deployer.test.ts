import { describe, it, expect, vi } from "vitest";
import { deployChildStore, type MasterStoreTarget } from "./child-store-deployer";
import { verifyGitHubReleaseAndSha } from "./release-verification";

const VALID_SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER_SHA = "fedcba9876543210fedcba9876543210fedcba98";

const BASE_STORE: MasterStoreTarget = {
  _id: "org_gts_1",
  name: "GTS",
  slug: "gts",
  status: "active",
  projectId: "3624307",
  devDeploymentId: "wooden-husky-604",
  devDeploymentUrl: "https://wooden-husky-604.convex.cloud",
  devStatus: "active",
  prodDeploymentId: "dashing-pigeon-675",
  prodDeploymentUrl: "https://dashing-pigeon-675.convex.cloud",
  prodStatus: "active",
};

function makeFetchMock(opts?: {
  store?: MasterStoreTarget | null;
  project?: { id: number | string; devDeploymentName?: string; prodDeploymentName?: string } | null;
  healthOk?: boolean;
  onCallback?: (args: any) => void;
}) {
  const store = opts?.store === undefined ? BASE_STORE : opts.store;
  const project =
    opts?.project === undefined
      ? {
          id: 3624307,
          devDeploymentName: "wooden-husky-604",
          prodDeploymentName: "dashing-pigeon-675",
        }
      : opts.project;

  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = String(url);
    if (urlStr.endsWith("/api/query") && urlStr.includes("master.convex.cloud")) {
      return new Response(JSON.stringify({ status: "success", value: store }), { status: 200 });
    }
    if (urlStr.includes("/v1/teams/559826/projects")) {
      return new Response(
        JSON.stringify({ items: project ? [project] : [] }),
        { status: 200 }
      );
    }
    if (urlStr.endsWith("/api/mutation") && urlStr.includes("master.convex.cloud")) {
      const body = JSON.parse(String(init?.body || "{}"));
      opts?.onCallback?.(body.args);
      return new Response(JSON.stringify({ status: "success", value: { deduplicated: false } }), {
        status: 200,
      });
    }
    if (urlStr.includes("/create_deploy_key")) {
      const dep = urlStr.split("/deployments/")[1].split("/")[0];
      return new Response(
        JSON.stringify({ deployKey: `prod:${dep}:secret_ephemeral_key_123` }),
        { status: 200 }
      );
    }
    if (urlStr.includes(".convex.cloud/api/query")) {
      return new Response(JSON.stringify({ status: "success", value: { _id: "child_org" } }), {
        status: opts?.healthOk === false ? 500 : 200,
      });
    }
    return new Response("Not Found", { status: 404 });
  }) as unknown as typeof fetch;
}

describe("child-store-deployer", () => {
  it("1. Valid Dev deployment targets devDeploymentId, runs migrations, and reports dev success", async () => {
    const callbacks: any[] = [];
    const cliCalls: Array<{ args: string[]; key: string }> = [];
    const fetchMock = makeFetchMock({ onCallback: (c) => callbacks.push(c) });

    const res = await deployChildStore(
      {
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "v1.2.0",
        commitSha: VALID_SHA,
        masterConvexUrl: "https://master.convex.cloud",
        provisioningSecret: "prov-secret",
        managementToken: "mgmt-token",
        teamId: "559826",
        expectedHeadSha: VALID_SHA,
      },
      {
        fetchFn: fetchMock,
        runConvexCli: (args, key) => {
          cliCalls.push({ args, key });
          if (args[0] === "run") return JSON.stringify({ applied: 1, pending: 0, results: [] });
          return "Deployed!";
        },
      }
    );

    expect(res.success).toBe(true);
    expect(res.environment).toBe("dev");
    expect(res.deploymentId).toBe("wooden-husky-604");
    expect(res.migrationsApplied).toBe(1);
    expect(cliCalls.map((c) => c.args[0])).toEqual(["deploy", "run"]);
    expect(cliCalls[0].key).toContain("wooden-husky-604");
    expect(callbacks.map((c) => [c.environment, c.status])).toEqual([
      ["dev", "deploying"],
      ["dev", "success"],
    ]);
  });

  it("2. Valid Production deployment targets prodDeploymentId and sends prod callbacks only", async () => {
    const callbacks: any[] = [];
    const cliCalls: Array<{ args: string[]; key: string }> = [];
    const fetchMock = makeFetchMock({ onCallback: (c) => callbacks.push(c) });

    const res = await deployChildStore(
      {
        storeSlug: "gts",
        environment: "prod",
        releaseTag: "v1.2.0",
        commitSha: VALID_SHA,
        masterConvexUrl: "https://master.convex.cloud",
        provisioningSecret: "prov-secret",
        managementToken: "mgmt-token",
        teamId: "559826",
        expectedHeadSha: VALID_SHA,
      },
      {
        fetchFn: fetchMock,
        runConvexCli: (args, key) => {
          cliCalls.push({ args, key });
          if (args[0] === "run") return JSON.stringify({ applied: 0, pending: 0, results: [] });
          return "Deployed!";
        },
      }
    );

    expect(res.environment).toBe("prod");
    expect(res.deploymentId).toBe("dashing-pigeon-675");
    expect(cliCalls[0].key).toContain("dashing-pigeon-675");
    expect(callbacks.map((c) => [c.environment, c.status])).toEqual([
      ["prod", "deploying"],
      ["prod", "success"],
    ]);
  });

  it("3. Rejects missing store, invalid environment, and missing dev/prod deployment metadata", async () => {
    await expect(
      deployChildStore(
        {
          storeSlug: "missing",
          environment: "dev",
          releaseTag: "v1.0.0",
          commitSha: VALID_SHA,
          masterConvexUrl: "https://master.convex.cloud",
          provisioningSecret: "prov-secret",
          managementToken: "mgmt-token",
          teamId: "559826",
          expectedHeadSha: VALID_SHA,
        },
        { fetchFn: makeFetchMock({ store: null }) }
      )
    ).rejects.toThrow(/not found in pos-master/);

    await expect(
      deployChildStore(
        {
          storeSlug: "gts",
          environment: "staging" as any,
          releaseTag: "v1.0.0",
          commitSha: VALID_SHA,
          masterConvexUrl: "https://master.convex.cloud",
          provisioningSecret: "prov-secret",
          managementToken: "mgmt-token",
          teamId: "559826",
          expectedHeadSha: VALID_SHA,
        },
        { fetchFn: makeFetchMock() }
      )
    ).rejects.toThrow(/must be "dev" or "prod"/);

    await expect(
      deployChildStore(
        {
          storeSlug: "gts",
          environment: "prod",
          releaseTag: "v1.0.0",
          commitSha: VALID_SHA,
          masterConvexUrl: "https://master.convex.cloud",
          provisioningSecret: "prov-secret",
          managementToken: "mgmt-token",
          teamId: "559826",
          expectedHeadSha: VALID_SHA,
        },
        {
          fetchFn: makeFetchMock({
            store: { ...BASE_STORE, prodDeploymentId: undefined, prodDeploymentUrl: undefined },
          }),
        }
      )
    ).rejects.toThrow(/does not have a prod deployment/);

    await expect(
      deployChildStore(
        {
          storeSlug: "gts",
          environment: "dev",
          releaseTag: "v1.0.0",
          commitSha: VALID_SHA,
          masterConvexUrl: "https://master.convex.cloud",
          provisioningSecret: "prov-secret",
          managementToken: "mgmt-token",
          teamId: "559826",
          expectedHeadSha: VALID_SHA,
        },
        {
          fetchFn: makeFetchMock({
            store: { ...BASE_STORE, devDeploymentId: undefined, devDeploymentUrl: undefined },
          }),
        }
      )
    ).rejects.toThrow(/does not have a dev deployment/);
  });

  it("4. Rejects cross-store / project-deployment mismatch", async () => {
    await expect(
      deployChildStore(
        {
          storeSlug: "gts",
          environment: "prod",
          releaseTag: "v1.0.0",
          commitSha: VALID_SHA,
          masterConvexUrl: "https://master.convex.cloud",
          provisioningSecret: "prov-secret",
          managementToken: "mgmt-token",
          teamId: "559826",
          expectedHeadSha: VALID_SHA,
        },
        {
          fetchFn: makeFetchMock({
            project: {
              id: 3624307,
              devDeploymentName: "wooden-husky-604",
              prodDeploymentName: "other-store-999",
            },
          }),
        }
      )
    ).rejects.toThrow(/Environment\/project mismatch/);
  });

  it("5. Rejects invalid release tag, commit SHA mismatch, and missing secrets (fail closed)", async () => {
    await expect(
      deployChildStore({
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "main",
        commitSha: VALID_SHA,
        masterConvexUrl: "https://master.convex.cloud",
        provisioningSecret: "prov-secret",
        managementToken: "mgmt-token",
        teamId: "559826",
        expectedHeadSha: VALID_SHA,
      })
    ).rejects.toThrow(/Invalid releaseTag/);

    await expect(
      deployChildStore({
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "v1.0.0",
        commitSha: VALID_SHA,
        masterConvexUrl: "https://master.convex.cloud",
        provisioningSecret: "prov-secret",
        managementToken: "mgmt-token",
        teamId: "559826",
        expectedHeadSha: OTHER_SHA,
      })
    ).rejects.toThrow(/Checked-out commit SHA mismatch/);

    await expect(
      deployChildStore({
        storeSlug: "gts",
        environment: "dev",
        releaseTag: "v1.0.0",
        commitSha: VALID_SHA,
        masterConvexUrl: "https://master.convex.cloud",
        provisioningSecret: "",
        managementToken: "mgmt-token",
        teamId: "559826",
        expectedHeadSha: VALID_SHA,
      })
    ).rejects.toThrow(/Server misconfiguration/);

    // GitHub Release SHA verification mismatch
    const ghFetch = vi.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes("/releases/tags/")) {
        return new Response(JSON.stringify({ draft: false, tag_name: "v1.0.0" }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ object: { type: "commit", sha: OTHER_SHA } }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    await expect(
      verifyGitHubReleaseAndSha({
        releaseTag: "v1.0.0",
        commitSha: VALID_SHA,
        githubToken: "gh-tok",
        fetchFn: ghFetch,
      })
    ).rejects.toThrow(/Commit SHA mismatch/);
  });

  it("6. Migration failure prevents success status and sanitizes secrets in error callback", async () => {
    const callbacks: any[] = [];
    const fetchMock = makeFetchMock({ onCallback: (c) => callbacks.push(c) });

    await expect(
      deployChildStore(
        {
          storeSlug: "gts",
          environment: "prod",
          releaseTag: "v1.2.0",
          commitSha: VALID_SHA,
          masterConvexUrl: "https://master.convex.cloud",
          provisioningSecret: "prov-secret",
          managementToken: "mgmt-token",
          teamId: "559826",
          expectedHeadSha: VALID_SHA,
        },
        {
          fetchFn: fetchMock,
          runConvexCli: (args) => {
            if (args[0] === "run") {
              throw new Error(
                "Migration failed with key prod:dashing-pigeon-675:supersecret123 and Bearer tok_abc"
              );
            }
            return "Deployed!";
          },
        }
      )
    ).rejects.toThrow(/\[REDACTED_DEPLOY_KEY\]/);

    expect(callbacks.map((c) => [c.environment, c.status])).toEqual([
      ["prod", "deploying"],
      ["prod", "failed"],
    ]);
    expect(callbacks[1].errorMessage).toContain("[REDACTED_DEPLOY_KEY]");
    expect(callbacks[1].errorMessage).toContain("Bearer [REDACTED]");
    expect(callbacks[1].errorMessage).not.toContain("supersecret123");
    expect(callbacks[1].errorMessage).not.toContain("tok_abc");
  });
});
