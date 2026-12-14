import {defineConfig} from '@playwright/test';
// URL=https://deployed-site runs the checks against a live deployment instead of a local production server.
const url=process.env.URL;
export default defineConfig({testDir:'e2e',use:{baseURL:url ?? 'http://127.0.0.1:3107',permissions:['microphone'],launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}},webServer:url ? undefined : {command:'npm run start -- --port 3107',url:'http://127.0.0.1:3107',reuseExistingServer:false,timeout:60000}});
