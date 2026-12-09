import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '@/config/env';

type UploadFileInput = {
  key: string;
  body: Buffer;
  contentType: string;
};

type DownloadedFile = {
  body: Buffer;
  contentType: string;
};

const projectRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const localStorageRoot = resolve(projectRoot, 'storage');

let bucketReadyPromise: Promise<void> | null = null;
let s3Client: S3Client | null = null;

const getS3Client = () => {
  s3Client ??= new S3Client({
    region: env.AWS_REGION,
    endpoint: env.AWS_S3_ENDPOINT,
    forcePathStyle: env.AWS_S3_FORCE_PATH_STYLE,
    credentials:
      env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
        ? {
            accessKeyId: env.AWS_ACCESS_KEY_ID,
            secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
          }
        : undefined,
  });

  return s3Client;
};

const ensureBucketExists = async () => {
  if (env.STORAGE_DRIVER !== 's3') {
    return;
  }

  if (!bucketReadyPromise) {
    bucketReadyPromise = (async () => {
      const client = getS3Client();

      try {
        await client.send(
          new HeadBucketCommand({
            Bucket: env.AWS_S3_BUCKET,
          })
        );
      } catch (error) {
        const statusCode =
          typeof error === 'object' && error !== null && '$metadata' in error
            ? (error.$metadata as { httpStatusCode?: number }).httpStatusCode
            : undefined;
        const errorName = error instanceof Error ? error.name : undefined;

        if (statusCode === 404 || errorName === 'NotFound' || errorName === 'NoSuchBucket') {
          await client.send(
            new CreateBucketCommand({
              Bucket: env.AWS_S3_BUCKET,
            })
          );
          return;
        }

        throw error;
      }
    })().catch((error) => {
      bucketReadyPromise = null;
      throw error;
    });
  }

  await bucketReadyPromise;
};

const streamToBuffer = async (body: unknown): Promise<Buffer> => {
  if (body instanceof Readable) {
    const chunks: Buffer[] = [];

    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
  }

  if (
    body &&
    typeof body === 'object' &&
    'transformToByteArray' in body &&
    typeof body.transformToByteArray === 'function'
  ) {
    return Buffer.from(await body.transformToByteArray());
  }

  throw new Error('Unsupported storage response body');
};

const resolveLocalPath = (key: string) => {
  const localPath = resolve(localStorageRoot, key);
  const relativePath = relative(localStorageRoot, localPath);
  if (relativePath.startsWith('..') || isAbsolute(relativePath)) {
    throw new Error('Invalid storage key');
  }
  return localPath;
};

export const storageService = {
  getReportFileKey(fileName: string, organizationId?: string) {
    return organizationId ? `reports/${organizationId}/${fileName}` : `reports/${fileName}`;
  },

  getReportDownloadUrl(fileName: string) {
    return `/exports/${fileName}`;
  },

  async uploadFile({ key, body, contentType }: UploadFileInput) {
    if (env.STORAGE_DRIVER === 's3') {
      await ensureBucketExists();
      await getS3Client().send(
        new PutObjectCommand({
          Bucket: env.AWS_S3_BUCKET,
          Key: key,
          Body: body,
          ContentType: contentType,
        })
      );
    } else {
      const localPath = resolveLocalPath(key);
      await mkdir(dirname(localPath), { recursive: true });
      await writeFile(localPath, body);
    }

    return {
      key,
    };
  },

  async downloadFile(key: string): Promise<DownloadedFile> {
    if (env.STORAGE_DRIVER === 's3') {
      try {
        const result = await getS3Client().send(
          new GetObjectCommand({
            Bucket: env.AWS_S3_BUCKET,
            Key: key,
          })
        );

        return {
          body: await streamToBuffer(result.Body),
          contentType: result.ContentType ?? 'application/octet-stream',
        };
      } catch (error) {
        if (
          (error instanceof Error && (error.name === 'NoSuchKey' || error.name === 'NotFound')) ||
          (typeof error === 'object' &&
            error !== null &&
            '$metadata' in error &&
            (error.$metadata as { httpStatusCode?: number }).httpStatusCode === 404)
        ) {
          throw new Error('Stored file not found');
        }

        throw error;
      }
    }

    try {
      return {
        body: await readFile(resolveLocalPath(key)),
        contentType: 'application/pdf',
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error('Stored file not found');
      }

      throw error;
    }
  },
};
