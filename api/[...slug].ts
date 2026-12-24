import { createApiApp } from '../server/apiApp.ts';

const app = createApiApp({ isServerless: true });

export default app;
