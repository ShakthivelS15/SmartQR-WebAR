import fs from 'node:fs/promises';
import path from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from '../config.js';

const s3Client =
  config.storageDriver === 's3'
    ? new S3Client({
        endpoint: config.s3.endpoint,
        region: config.s3.region,
        credentials: {
          accessKeyId: config.s3.accessKey,
          secretAccessKey: config.s3.secretKey,
        },
        forcePathStyle: config.s3.forcePathStyle,
      })
    : null;

export async function putObject(key: string, body: Buffer, contentType: string): Promise<string> {
  if (config.storageDriver === 's3' && s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: config.s3.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    );
    return key;
  }

  const fullPath = path.resolve(config.localStoragePath, key);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, body);
  return key;
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  if (config.storageDriver === 's3' && s3Client) {
    const res = await s3Client.send(
      new GetObjectCommand({ Bucket: config.s3.bucket, Key: key })
    );
    const chunks: Uint8Array[] = [];
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  const fullPath = path.resolve(config.localStoragePath, key);
  return fs.readFile(fullPath);
}

export async function deleteObject(key: string): Promise<void> {
  if (config.storageDriver === 's3' && s3Client) {
    await s3Client.send(
      new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key })
    );
    return;
  }

  const fullPath = path.resolve(config.localStoragePath, key);
  await fs.rm(fullPath, { force: true });
}

export async function getMediaUrl(key: string, expiresInSec = 3600): Promise<string> {
  if (config.storageDriver === 's3' && s3Client) {
    return getSignedUrl(
      s3Client,
      new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }),
      { expiresIn: expiresInSec }
    );
  }
  return `/media/${encodeURIComponent(key)}`;
}
