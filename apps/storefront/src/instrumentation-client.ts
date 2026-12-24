import { watchPageErrors } from '@mu/api-client';

// Next.js runs this file before the page becomes interactive.
watchPageErrors({ scripts: '/_next/' });
