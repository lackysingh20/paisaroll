import { createApp } from '../app';
import { serveApp } from '../core/serve';

serveApp('api', createApp());
