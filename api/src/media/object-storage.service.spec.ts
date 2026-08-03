import { Test } from '@nestjs/testing';
import { ObjectStorageService } from './object-storage.service';

const mockSend = jest.fn();

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
  PutObjectCommand: jest.fn().mockImplementation((input) => ({ input })),
}));

describe('ObjectStorageService', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  async function buildService(): Promise<ObjectStorageService> {
    const moduleRef = await Test.createTestingModule({
      providers: [ObjectStorageService],
    }).compile();
    return moduleRef.get(ObjectStorageService);
  }

  function clearObjectStorageEnv() {
    delete process.env.OBJECT_STORAGE_ENDPOINT;
    delete process.env.OBJECT_STORAGE_BUCKET;
    delete process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
    delete process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;
    delete process.env.OBJECT_STORAGE_PUBLIC_URL;
  }

  it('is not configured when no OBJECT_STORAGE_* env vars are set', async () => {
    clearObjectStorageEnv();
    const service = await buildService();
    expect(service.configured).toBe(false);
  });

  it('is not configured when only some of the required env vars are set', async () => {
    clearObjectStorageEnv();
    process.env.OBJECT_STORAGE_ENDPOINT =
      'https://example.r2.cloudflarestorage.com';
    process.env.OBJECT_STORAGE_BUCKET = 'rally-media';
    // access key / secret / public URL deliberately left unset
    const service = await buildService();
    expect(service.configured).toBe(false);
  });

  it('is configured when every required env var is set', async () => {
    clearObjectStorageEnv();
    process.env.OBJECT_STORAGE_ENDPOINT =
      'https://example.r2.cloudflarestorage.com';
    process.env.OBJECT_STORAGE_BUCKET = 'rally-media';
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID = 'key';
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = 'secret';
    process.env.OBJECT_STORAGE_PUBLIC_URL = 'https://media.rally.example';
    const service = await buildService();
    expect(service.configured).toBe(true);
  });

  it('uploads and returns the constructed public URL when configured', async () => {
    clearObjectStorageEnv();
    process.env.OBJECT_STORAGE_ENDPOINT =
      'https://example.r2.cloudflarestorage.com';
    process.env.OBJECT_STORAGE_BUCKET = 'rally-media';
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID = 'key';
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = 'secret';
    process.env.OBJECT_STORAGE_PUBLIC_URL = 'https://media.rally.example/';
    mockSend.mockResolvedValue({});

    const service = await buildService();
    const url = await service.upload(
      'avatars/abc.jpg',
      Buffer.from('x'),
      'image/jpeg',
    );

    expect(url).toBe('https://media.rally.example/avatars/abc.jpg');
    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it('throws rather than silently no-opping if upload is called while unconfigured', async () => {
    clearObjectStorageEnv();
    const service = await buildService();
    await expect(
      service.upload('avatars/abc.jpg', Buffer.from('x'), 'image/jpeg'),
    ).rejects.toThrow('unconfigured');
  });

  it('propagates a real upload failure rather than swallowing it', async () => {
    clearObjectStorageEnv();
    process.env.OBJECT_STORAGE_ENDPOINT =
      'https://example.r2.cloudflarestorage.com';
    process.env.OBJECT_STORAGE_BUCKET = 'rally-media';
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID = 'key';
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = 'secret';
    process.env.OBJECT_STORAGE_PUBLIC_URL = 'https://media.rally.example';
    mockSend.mockRejectedValue(new Error('bucket does not exist'));

    const service = await buildService();
    await expect(
      service.upload('avatars/abc.jpg', Buffer.from('x'), 'image/jpeg'),
    ).rejects.toThrow('bucket does not exist');
  });
});
