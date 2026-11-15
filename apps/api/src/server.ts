import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

const env = loadEnv();
createApp({ webOrigin: env.WEB_ORIGIN }).listen(env.PORT, () => {
  console.log(`API UniConnect sur http://localhost:${env.PORT}`);
});