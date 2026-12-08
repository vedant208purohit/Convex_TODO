"use node";

import { S3Client, HeadBucketCommand, PutObjectCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v } from "convex/values";
import { action } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { Id, Doc } from "./_generated/dataModel";
import { logFromAction, captureActionException } from "./telemetry";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicDomain?: string;
  endpoint: string;
}

export interface CreateAssetUploadResult {
  assetId: Id<"organization_assets">;
  uploadUrl: string;
  storageKey: string;
  expiresAt: number;
  contentType: string;
}

export interface ConfirmAssetUploadResult {
  success: boolean;
  assetId: Id<"organization_assets">;
  storageKey: string;
  status: string;
  alreadyConfirmed?: boolean;
}

export interface GetAssetDownloadUrlResult {
  downloadUrl: string;
  expiresAt: number;
  fileName: string;
  contentType: string;
  fileSize: number;
  assetId: Id<"organization_assets">;
}

export interface DeleteAssetResult {
  success: boolean;
  assetId: Id<"organization_assets">;
  storageKey: string;
  status: "deleted";
  deletedAt: number;
  alreadyDeleted?: boolean;
}

/**
 * Supported asset categories for POS storage.
 */
export const ALLOWED_ASSET_TYPES = [
  "logo",
  "icon",
  "menu_image",
  "menu_3d_model",
  "menu_3d_model_ios",
  "menu_video",
  "menu_pdf",
  "product_image",
  "invoice_pdf",
  "bill_pdf",
  "carousel_image",
  "about_us_image",
  "qr_code",
  "document",
  "general",
  "test",
] as const;

export type AssetType = (typeof ALLOWED_ASSET_TYPES)[number];

/**
 * Supported MIME types, max file sizes, and default extensions.
 */
export const ALLOWED_MIME_TYPES: Record<string, { maxSizeBytes: number; defaultExt: string }> = {
  // Images (max 10MB)
  "image/jpeg": { maxSizeBytes: 10 * 1024 * 1024, defaultExt: "jpg" },
  "image/png": { maxSizeBytes: 10 * 1024 * 1024, defaultExt: "png" },
  "image/webp": { maxSizeBytes: 10 * 1024 * 1024, defaultExt: "webp" },
  "image/gif": { maxSizeBytes: 10 * 1024 * 1024, defaultExt: "gif" },
  "image/svg+xml": { maxSizeBytes: 5 * 1024 * 1024, defaultExt: "svg" },

  // Documents (max 25MB for PDFs)
  "application/pdf": { maxSizeBytes: 25 * 1024 * 1024, defaultExt: "pdf" },

  // Media & 3D models (max 100MB)
  "video/mp4": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "mp4" },
  "video/webm": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "webm" },
  "video/quicktime": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "mov" },
  "model/gltf-binary": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "glb" },
  "model/gltf+json": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "gltf" },
  "model/vnd.usdz+zip": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "usdz" },
  "model/usdz+zip": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "usdz" },
  "model/usdz": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "usdz" },
  "application/octet-stream": { maxSizeBytes: 100 * 1024 * 1024, defaultExt: "bin" },

  // Plain text (for test/diagnostics, max 2MB)
  "text/plain": { maxSizeBytes: 2 * 1024 * 1024, defaultExt: "txt" },
};

/**
 * Resolves content type from filename extension if content type is generic or unknown.
 */
export function resolveContentType(contentType: string, fileName: string): string {
  if (contentType && contentType !== "application/octet-stream" && ALLOWED_MIME_TYPES[contentType]) {
    return contentType;
  }
  const ext = fileName.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "glb":
      return "model/gltf-binary";
    case "gltf":
      return "model/gltf+json";
    case "usdz":
      return "model/vnd.usdz+zip";
    case "mp4":
      return "video/mp4";
    case "mov":
      return "video/quicktime";
    case "webm":
      return "video/webm";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "svg":
      return "image/svg+xml";
    case "pdf":
      return "application/pdf";
    default:
      return contentType || "application/octet-stream";
  }
}

/**
 * Validates and retrieves Cloudflare R2 configuration from environment variables.
 * Throws a descriptive error if any required variable is missing.
 */
export function getR2Config(): R2Config {
  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = (process.env.R2_BUCKET_NAME || "").trim();
  const publicDomain = process.env.R2_PUBLIC_DOMAIN?.trim();

  const missing: string[] = [];
  if (!accountId) missing.push("R2_ACCOUNT_ID");
  if (!accessKeyId) missing.push("R2_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("R2_SECRET_ACCESS_KEY");
  if (!bucketName) missing.push("R2_BUCKET_NAME");

  if (missing.length > 0) {
    throw new Error(
      `Missing required Cloudflare R2 environment variables: ${missing.join(", ")}. ` +
      "Ensure these are set in your Convex deployment environment."
    );
  }

  return {
    accountId: accountId!,
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
    bucketName: bucketName!,
    publicDomain: publicDomain || undefined,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

/**
 * Returns an S3Client configured for Cloudflare R2 using current environment configuration.
 */
export function getR2Client(): S3Client {
  const config = getR2Config();
  return new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

/**
 * Resets the S3Client instance.
 */
export function resetR2ClientCache(): void {
  // No-op (S3Client dynamically created per call)
}

/**
 * Sanitizes a client-provided file name to remove path traversal, directory separators,
 * control characters, and unsafe characters.
 */
export function sanitizeFileName(rawName: string, defaultExt: string): { baseName: string; ext: string } {
  const cleanName = rawName
    .replace(/[\0\x00-\x1f\x7f]/g, "")
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/\.\.+/g, "_")
    .trim();

  const lastDotIndex = cleanName.lastIndexOf(".");
  let baseName = lastDotIndex > 0 ? cleanName.substring(0, lastDotIndex) : cleanName;
  let ext = lastDotIndex > 0 ? cleanName.substring(lastDotIndex + 1).toLowerCase() : "";

  baseName = baseName.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/__+/g, "_").replace(/^_+|_+$/g, "");
  if (!baseName) {
    baseName = "asset";
  }

  ext = ext.replace(/[^a-zA-Z0-9]/g, "");
  if (!ext) {
    ext = defaultExt;
  }

  return { baseName, ext };
}

/**
 * Generates a scoped, unique, and safe R2 storage key.
 * Format: organizations/<organizationId>/<assetType>/<timestamp>-<randomId>-<baseName>.<ext>
 */
export function generateR2StorageKey(
  organizationId: string,
  assetType: string,
  rawFileName: string,
  mimeType: string
): string {
  const cleanOrgId = String(organizationId).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleanOrgId) {
    throw new Error("Invalid organizationId: must contain valid identifier characters.");
  }

  const cleanAssetType = assetType.toLowerCase().replace(/[^a-zA-Z0-9_-]/g, "");
  const mimeConfig = ALLOWED_MIME_TYPES[mimeType];
  const defaultExt = mimeConfig?.defaultExt || "bin";

  const { baseName, ext } = sanitizeFileName(rawFileName, defaultExt);
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 10);

  return `organizations/${cleanOrgId}/${cleanAssetType}/${timestamp}-${randomSuffix}-${baseName}.${ext}`;
}

/**
 * Validates the upload request parameters.
 */
export function validateUploadRequest(args: {
  assetType: string;
  fileName: string;
  contentType: string;
  fileSize: number;
}): { effectiveContentType: string } {
  // 1. Asset Type Validation
  const isKnownAssetType = (ALLOWED_ASSET_TYPES as readonly string[]).includes(args.assetType);
  if (!isKnownAssetType && !/^[a-zA-Z0-9_-]{2,30}$/.test(args.assetType)) {
    throw new Error(
      `Invalid assetType '${args.assetType}'. Allowed types: ${ALLOWED_ASSET_TYPES.join(", ")}`
    );
  }

  // 2. MIME Type Validation
  const effectiveContentType = resolveContentType(args.contentType, args.fileName);
  const mimeConfig = ALLOWED_MIME_TYPES[effectiveContentType];
  if (!mimeConfig) {
    throw new Error(
      `Unsupported contentType '${args.contentType}'. Supported types: ${Object.keys(ALLOWED_MIME_TYPES).join(", ")}`
    );
  }

  // 3. File Size Validation
  if (typeof args.fileSize !== "number" || isNaN(args.fileSize) || args.fileSize <= 0) {
    throw new Error("Invalid fileSize: must be a positive number greater than 0 bytes.");
  }

  if (args.fileSize > mimeConfig.maxSizeBytes) {
    const maxMb = (mimeConfig.maxSizeBytes / (1024 * 1024)).toFixed(1);
    const actualMb = (args.fileSize / (1024 * 1024)).toFixed(2);
    throw new Error(
      `File size (${actualMb}MB) exceeds the maximum allowed size of ${maxMb}MB for contentType '${effectiveContentType}'.`
    );
  }

  return { effectiveContentType };
}

/**
 * Minimal safe Convex Action to test backend connectivity to Cloudflare R2.
 * Performs a read-only HeadBucket check against the configured bucket.
 */
export const testConnection = action({
  args: {},
  handler: async () => {
    try {
      const config = getR2Config();
      const client = getR2Client();

      const command = new HeadBucketCommand({
        Bucket: config.bucketName,
      });

      await client.send(command);

      return {
        ok: true,
        message: `Successfully connected to Cloudflare R2 bucket: ${config.bucketName}`,
        bucketName: config.bucketName,
      };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error during R2 connectivity test";
      return {
        ok: false,
        message: "Failed to connect to Cloudflare R2.",
        error: errorMessage,
      };
    }
  },
});

/**
 * Generates a presigned Cloudflare R2 PUT upload URL (Phase 2 API).
 */
export const generateUploadUrl = action({
  args: {
    assetType: v.string(),
    fileName: v.string(),
    contentType: v.string(),
    fileSize: v.number(),
    organizationId: v.optional(v.union(v.id("organizations"), v.string())),
  },
  handler: async (ctx, args) => {
    // 1. Authenticate caller
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated: A valid Clerk session is required to generate upload URLs.");
    }

    // 2. Resolve organization scope
    let orgId = args.organizationId;
    if (!orgId) {
      const orgs = await ctx.runQuery(api.organizations.list);
      const defaultOrg = orgs && orgs.length > 0 ? orgs[0] : null;
      if (!defaultOrg) {
        throw new Error("Organization not found: Ensure the store organization is initialized.");
      }
      orgId = defaultOrg._id;
    }

    if (!orgId) {
      throw new Error("Organization not found.");
    }

    // 3. Validate upload parameters
    const { effectiveContentType } = validateUploadRequest({
      assetType: args.assetType,
      fileName: args.fileName,
      contentType: args.contentType,
      fileSize: args.fileSize,
    });

    // 4. Generate scoped, safe storage key
    const storageKey = generateR2StorageKey(
      String(orgId),
      args.assetType,
      args.fileName,
      effectiveContentType
    );

    // 5. Generate presigned PUT URL
    const config = getR2Config();
    const client = getR2Client();
    const expiresInSeconds = 900; // 15 minutes

    const command = new PutObjectCommand({
      Bucket: config.bucketName,
      Key: storageKey,
      ContentType: effectiveContentType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });

    return {
      uploadUrl,
      storageKey,
      expiresAt: Date.now() + expiresInSeconds * 1000,
      contentType: effectiveContentType,
    };
  },
});

/**
 * Phase 3: Creates an organization_assets record in "pending" status and returns
 * a presigned PUT upload URL with the newly created assetId.
 */
export const createAssetUpload = action({
  args: {
    assetType: v.string(),
    fileName: v.string(),
    contentType: v.string(),
    fileSize: v.number(),
    organizationId: v.optional(v.union(v.id("organizations"), v.string())),
  },
  handler: async (ctx, args): Promise<CreateAssetUploadResult> => {
    try {
      // 1. Authenticate caller
      const identity = await ctx.auth.getUserIdentity();
      if (!identity) {
        throw new Error("Unauthenticated: A valid Clerk session is required to initiate asset uploads.");
      }

      // 2. Resolve organization scope
      let orgId = args.organizationId;
      if (!orgId) {
        const orgs = await ctx.runQuery(api.organizations.list);
        const defaultOrg = orgs && orgs.length > 0 ? orgs[0] : null;
        if (!defaultOrg) {
          throw new Error("Organization not found: Ensure the store organization is initialized.");
        }
        orgId = defaultOrg._id;
      }

      if (!orgId) {
        throw new Error("Organization not found.");
      }

      // 3. Validate upload parameters
      const { effectiveContentType } = validateUploadRequest({
        assetType: args.assetType,
        fileName: args.fileName,
        contentType: args.contentType,
        fileSize: args.fileSize,
      });

      // 4. Generate scoped storage key
      const storageKey = generateR2StorageKey(
        String(orgId),
        args.assetType,
        args.fileName,
        effectiveContentType
      );

      // 5. Insert pending metadata record in organization_assets
      const normalizedOrgId = orgId as Id<"organizations">;
      const assetId: Id<"organization_assets"> = await ctx.runMutation(
        internal.organizationAssets.internalCreatePending,
        {
          organizationId: normalizedOrgId,
          storageKey,
          fileName: args.fileName,
          contentType: effectiveContentType,
          fileSize: args.fileSize,
          assetType: args.assetType,
          createdBy: identity.subject,
        }
      );

      // 6. Generate presigned PUT upload URL
      const config = getR2Config();
      const client = getR2Client();
      const expiresInSeconds = 900; // 15 minutes

      const command = new PutObjectCommand({
        Bucket: config.bucketName,
        Key: storageKey,
        ContentType: effectiveContentType,
      });

      const uploadUrl = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });

      await logFromAction({
        application: "pos-default",
        functionName: "r2:createAssetUpload",
        operation: "r2_asset_presign",
        severityText: "INFO",
        organizationId: String(orgId),
        message: `Generated R2 upload URL for ${args.fileName} (${args.assetType})`,
        attributes: {
          assetId,
          assetType: args.assetType,
          fileSize: args.fileSize,
          contentType: effectiveContentType,
        },
      });

      return {
        assetId,
        uploadUrl,
        storageKey,
        expiresAt: Date.now() + expiresInSeconds * 1000,
        contentType: args.contentType,
      };
    } catch (err: unknown) {
      await captureActionException(err, {
        application: "pos-default",
        functionName: "r2:createAssetUpload",
        operation: "r2_asset_presign",
        attributes: {
          assetType: args.assetType,
          fileName: args.fileName,
        },
      });
      throw err;
    }
  },
});

/**
 * Phase 3: Confirms that an upload completed by verifying the R2 object exists
 * via a HeadObject check and transitioning the asset status to "uploaded".
 */
export const confirmAssetUpload = action({
  args: {
    assetId: v.id("organization_assets"),
  },
  handler: async (ctx, args): Promise<ConfirmAssetUploadResult> => {
    // 1. Authenticate caller
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated: A valid Clerk session is required to confirm asset uploads.");
    }

    // 2. Fetch asset record from database
    const asset: Doc<"organization_assets"> | null = await ctx.runQuery(
      internal.organizationAssets.internalGet,
      {
        id: args.assetId,
      }
    );

    if (!asset) {
      throw new Error(`Asset not found: ${args.assetId}`);
    }

    // 3. Prevent invalid lifecycle transitions
    if (asset.status === "deleted" || asset.deletedAt !== undefined) {
      throw new Error("Invalid state transition: Cannot confirm a deleted asset.");
    }

    const config = getR2Config();
    const client = getR2Client();

    // 4. Idempotency Check: if already uploaded, verify R2 object still exists and return success
    if (asset.status === "uploaded") {
      try {
        await client.send(
          new HeadObjectCommand({
            Bucket: config.bucketName,
            Key: asset.storageKey,
          })
        );
        return {
          success: true,
          assetId: asset._id,
          storageKey: asset.storageKey,
          status: "uploaded",
          alreadyConfirmed: true,
        };
      } catch (err: unknown) {
        throw new Error(
          `Asset record is marked uploaded but object was not found in storage: ${err instanceof Error ? err.message : "HeadObject failed"}`
        );
      }
    }

    // 5. Verify R2 object exists via HeadObjectCommand
    try {
      const headResult = await client.send(
        new HeadObjectCommand({
          Bucket: config.bucketName,
          Key: asset.storageKey,
        })
      );

      // 6. Update status to "uploaded" with verified metadata
      const updated = await ctx.runMutation(internal.organizationAssets.internalMarkUploaded, {
        assetId: asset._id,
        fileSize: headResult.ContentLength ?? asset.fileSize,
        contentType: headResult.ContentType ?? asset.contentType,
      });

      await logFromAction({
        application: "pos-default",
        functionName: "r2:confirmAssetUpload",
        operation: "r2_asset_confirm",
        severityText: "INFO",
        organizationId: String(asset.organizationId),
        message: `R2 asset upload confirmed for ${asset.fileName} (${asset.storageKey})`,
        attributes: {
          assetId: asset._id,
          fileSize: headResult.ContentLength ?? asset.fileSize,
          contentType: headResult.ContentType ?? asset.contentType,
        },
      });

      return {
        success: true,
        assetId: updated?._id || asset._id,
        storageKey: asset.storageKey,
        status: "uploaded",
      };
    } catch (err: unknown) {
      await captureActionException(err, {
        application: "pos-default",
        functionName: "r2:confirmAssetUpload",
        operation: "r2_asset_confirm",
        organizationId: String(asset.organizationId),
        attributes: {
          assetId: asset._id,
          storageKey: asset.storageKey,
        },
      });

      // Mark as failed in database if R2 object does not exist
      await ctx.runMutation(internal.organizationAssets.internalMarkFailed, {
        assetId: asset._id,
        reason: err instanceof Error ? err.message : "R2 object not found during confirmation",
      });

      throw new Error(
        `Failed to confirm asset upload: Object '${asset.storageKey}' not found in R2 storage.`
      );
    }
  },
});

/**
 * Phase 3 Step 3.3: Generates a short-lived signed GET download URL for an uploaded asset.
 * Enforces authentication, organization authorization, asset status verification,
 * and uses the trusted storageKey from database metadata.
 */
export const getAssetDownloadUrl = action({
  args: {
    assetId: v.id("organization_assets"),
    expiresInSeconds: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<GetAssetDownloadUrlResult> => {
    // 1. Authenticate caller
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated: A valid Clerk session is required to download assets.");
    }

    // 2. Fetch asset record from database
    const asset: Doc<"organization_assets"> | null = await ctx.runQuery(
      internal.organizationAssets.internalGet,
      {
        id: args.assetId,
      }
    );

    if (!asset || asset.deletedAt !== undefined || asset.status === "deleted") {
      throw new Error(`Asset not found: ${args.assetId}`);
    }

    // 3. Verify organization authorization
    const org = await ctx.runQuery(api.organizations.get, { id: asset.organizationId });
    if (!org || org.deletedAt !== undefined) {
      throw new Error("Organization not found or access denied.");
    }

    // 4. Validate asset state: only "uploaded" assets can be downloaded
    if (asset.status === "pending") {
      throw new Error("Cannot generate download URL: Asset upload is still pending confirmation.");
    }
    if (asset.status === "failed") {
      throw new Error("Cannot generate download URL: Asset upload failed.");
    }
    if (asset.status !== "uploaded") {
      throw new Error(`Cannot generate download URL for asset in '${asset.status}' state.`);
    }

    // 5. Generate short-lived signed GET URL (default 15 minutes / 900 seconds)
    const config = getR2Config();
    const client = getR2Client();
    const expiresIn = Math.min(Math.max(args.expiresInSeconds || 900, 60), 900);

    const command = new GetObjectCommand({
      Bucket: config.bucketName,
      Key: asset.storageKey,
    });

    const downloadUrl = await getSignedUrl(client, command, { expiresIn });

    return {
      downloadUrl,
      expiresAt: Date.now() + expiresIn * 1000,
      fileName: asset.fileName,
      contentType: asset.contentType,
      fileSize: asset.fileSize,
      assetId: asset._id,
    };
  },
});

/**
 * Phase 3 Step 3.4: Securely deletes an asset from Cloudflare R2 storage
 * and updates Convex metadata to "deleted" status with deletedAt timestamp.
 * Safely handles idempotency for already deleted assets.
 */
export const deleteAsset = action({
  args: {
    assetId: v.id("organization_assets"),
  },
  handler: async (ctx, args): Promise<DeleteAssetResult> => {
    // 1. Authenticate caller
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthenticated: A valid Clerk session is required to delete assets.");
    }

    // 2. Fetch asset record from database
    const asset: Doc<"organization_assets"> | null = await ctx.runQuery(
      internal.organizationAssets.internalGet,
      {
        id: args.assetId,
      }
    );

    if (!asset) {
      throw new Error(`Asset not found: ${args.assetId}`);
    }

    // 3. Verify organization authorization
    const org = await ctx.runQuery(api.organizations.get, { id: asset.organizationId });
    if (!org || org.deletedAt !== undefined) {
      throw new Error("Organization not found or access denied.");
    }

    // 4. Idempotency Check: if already marked deleted, return immediately
    if (asset.status === "deleted" || asset.deletedAt !== undefined) {
      return {
        success: true,
        assetId: asset._id,
        storageKey: asset.storageKey,
        status: "deleted",
        deletedAt: asset.deletedAt ?? Date.now(),
        alreadyDeleted: true,
      };
    }

    // 5. Delete object from Cloudflare R2
    const config = getR2Config();
    const client = getR2Client();

    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucketName,
          Key: asset.storageKey,
        })
      );
    } catch (err: unknown) {
      // Do NOT mark as deleted in Convex if R2 deletion failed
      throw new Error(
        `Failed to delete asset from R2 storage: ${err instanceof Error ? err.message : "R2 deletion error"}`
      );
    }

    // 6. Update Convex metadata record to "deleted"
    const updated = await ctx.runMutation(internal.organizationAssets.internalMarkDeleted, {
      assetId: asset._id,
    });

    return {
      success: true,
      assetId: asset._id,
      storageKey: asset.storageKey,
      status: "deleted",
      deletedAt: updated?.deletedAt ?? Date.now(),
    };
  },
});


