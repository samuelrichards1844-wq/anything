// Long-running server for local development and Render. Vercel uses api/index.ts instead.
import { app } from "./app";
import { config } from "./lib/config";

app.listen(config.port, () => {
  console.log(`celeray-backend listening on http://localhost:${config.port}`);
});
