import { makeApp } from "./app";
await makeApp().listen({ port: 3401, host: "127.0.0.1" });
