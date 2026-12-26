import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import "./assets/globals.css";
import { initAuth } from "./stores/auth";
import { initSiteContent } from "./stores/site";
import { initTheme } from "./stores/theme";
import { initMcWiki } from "./lib/mc-items";

initAuth();
initSiteContent();
initTheme();
initMcWiki();

const app = createApp(App);
app.use(router);
void router.isReady().then(() => app.mount("#app"));
