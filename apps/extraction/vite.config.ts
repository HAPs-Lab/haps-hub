import { hapsApp } from '../../core/vite/app';
import pkg from './package.json' with { type: 'json' };

export default hapsApp(pkg, { port: 5179, envDir: '../..', offline: 'Extraction Tracker' });
