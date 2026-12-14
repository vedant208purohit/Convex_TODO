const envIssuer = process.env.CLERK_JWT_ISSUER_DOMAIN?.trim();
const reviewerIssuer = process.env.CONVEX_SITE_URL?.trim().replace(/\/+$/, "");

const domains = new Set<string>();
if (envIssuer) {
  domains.add(envIssuer);
}
domains.add("https://modest-raptor-18.clerk.accounts.dev");
domains.add("https://neat-oyster-3072.clerk.accounts.dev");
if (reviewerIssuer) {
  domains.add(reviewerIssuer);
}

const authConfig = {
  providers: Array.from(domains).map((domain) => ({
    domain,
    applicationID: "convex",
  })),
};

export default authConfig;

