import type { LaunchItem } from '../types';

export const LAUNCH_TEMPLATE: ReadonlyArray<Omit<LaunchItem, 'done' | 'completedAt'>> = [
  {
    id: 'domain',
    label: 'Connect the production domain',
    description: 'Point DNS at the host, enforce HTTPS, and redirect the preferred canonical host.',
    group: 'Foundation',
  },
  {
    id: 'analytics',
    label: 'Verify privacy-friendly analytics',
    description: 'Test page views and key conversion events in production; exclude your own visits.',
    group: 'Foundation',
  },
  {
    id: 'metadata',
    label: 'Check metadata and social previews',
    description: 'Set a unique title, description, favicon, canonical URL, and Open Graph image.',
    group: 'Foundation',
  },
  {
    id: 'privacy',
    label: 'Publish a privacy page',
    description: 'Explain collected data, cookies, processors, retention, and a deletion contact.',
    group: 'Trust',
  },
  {
    id: 'terms',
    label: 'Add terms and support details',
    description: 'Set expectations for billing, acceptable use, refunds, and how users get help.',
    group: 'Trust',
  },
  {
    id: 'errors',
    label: 'Enable error monitoring',
    description: 'Capture client and server exceptions, attach release versions, and test the alert.',
    group: 'Operations',
  },
  {
    id: 'backups',
    label: 'Run and restore a backup',
    description: 'Schedule encrypted backups and prove recovery with a test restore, not just a green job.',
    group: 'Operations',
  },
  {
    id: 'uptime',
    label: 'Configure uptime alerts',
    description: 'Monitor the real public URL from outside your host and choose an escalation channel.',
    group: 'Operations',
  },
  {
    id: 'performance',
    label: 'Audit mobile performance',
    description: 'Check Core Web Vitals, image sizes, caching, and the main flow on a slower connection.',
    group: 'Operations',
  },
  {
    id: 'rollback',
    label: 'Document rollback and ownership',
    description: 'Record deploy, rollback, credential rotation, and renewal steps in one safe place.',
    group: 'Operations',
  },
];
