import { createWorkerApp } from '../app';
import { serveApp } from '../core/serve';

serveApp('worker', createWorkerApp());
