import { S3Client } from '@aws-sdk/client-s3';
import { GenericContainer, Wait } from 'testcontainers';

/** SeaweedFS has the S3 interface and checks every signature, like R2. */
export const startS3 = async () => {
  const credentials = { accessKeyId: 'accessKey1', secretAccessKey: 'verySecretKey1' };
  const identity = { name: 'server', credentials: [{ accessKey: 'accessKey1', secretKey: 'verySecretKey1' }] };
  const container = await new GenericContainer('chrislusf/seaweedfs:4.59')
    .withCopyContentToContainer([
      {
        content: JSON.stringify({ identities: [{ ...identity, actions: ['Admin', 'Read', 'Write', 'List'] }] }),
        target: '/etc/s3.json',
      },
    ])
    .withCommand(['server', '-dir=/data', '-s3', '-s3.config=/etc/s3.json'])
    .withExposedPorts(8333)
    .withWaitStrategy(Wait.forLogMessage(/Start Seaweed S3 API Server/))
    .start();
  const endpoint = `http://${container.getHost()}:${container.getMappedPort(8333)}`;
  const client = new S3Client({ region: 'us-east-1', endpoint, forcePathStyle: true, credentials });
  return { container, endpoint, credentials, client };
};
