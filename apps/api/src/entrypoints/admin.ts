import { createAdminApp } from '../app';
import { serveApp } from '../core/serve';

serveApp('admin-api', createAdminApp());
