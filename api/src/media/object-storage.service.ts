import { Injectable, Logger } from '@nestjs/common';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

/**
 * Roadmap V2 1.5 — object storage for media uploads (avatars/covers),
 * replacing local-disk `diskStorage`, which silently loses every file the
 * moment the API runs on more than one instance or redeploys on an
 * ephemeral filesystem. Uses the plain S3 API (works against any
 * S3-compatible provider via a custom endpoint — Railway's own bucket
 * add-on, Cloudflare R2, MinIO, real AWS S3 — per the founder's Phase 0
 * decision of "Railway-native / S3-compatible storage").
 *
 * Same optional-credentials-graceful-fallback convention as every other
 * vendor integration this task's roadmap added (KavenegarSmsProvider,
 * SmtpEmailProvider, instrument.ts): when unconfigured, `configured`
 * is false and multer.config.ts's storage engine falls back to local disk
 * instead — local dev/CI never need a real bucket to run.
 */
@Injectable()
export class ObjectStorageService {
  private readonly logger = new Logger(ObjectStorageService.name);
  private readonly client: S3Client | null;
  private readonly bucket: string | undefined;
  private readonly publicUrlBase: string | undefined;

  readonly configured: boolean;

  constructor() {
    const endpoint = process.env.OBJECT_STORAGE_ENDPOINT;
    const bucket = process.env.OBJECT_STORAGE_BUCKET;
    const accessKeyId = process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
    const secretAccessKey = process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;
    this.publicUrlBase = process.env.OBJECT_STORAGE_PUBLIC_URL;

    this.configured = !!(
      endpoint &&
      bucket &&
      accessKeyId &&
      secretAccessKey &&
      this.publicUrlBase
    );
    this.bucket = bucket;

    this.client = this.configured
      ? new S3Client({
          endpoint,
          region: process.env.OBJECT_STORAGE_REGION ?? 'auto',
          credentials: {
            accessKeyId: accessKeyId!,
            secretAccessKey: secretAccessKey!,
          },
          // S3-compatible providers other than AWS itself (R2, MinIO,
          // Railway's own bucket add-on) generally require path-style
          // addressing rather than AWS's virtual-hosted-style buckets.
          forcePathStyle: true,
        })
      : null;

    if (!this.configured) {
      this.logger.warn(
        'OBJECT_STORAGE_* env vars not fully configured — media uploads will fall back to local disk (see multer.config.ts). Wrong for any real deployment with more than one instance or an ephemeral filesystem.',
      );
    }
  }

  /** @returns the public URL the uploaded object is reachable at. */
  async upload(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<string> {
    if (!this.client || !this.bucket || !this.publicUrlBase) {
      throw new Error('ObjectStorageService.upload called while unconfigured');
    }
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return `${this.publicUrlBase.replace(/\/$/, '')}/${key}`;
  }
}
