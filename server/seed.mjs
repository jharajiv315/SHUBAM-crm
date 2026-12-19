import { seed } from "./db.mjs";
await seed();
console.log("Database initialized.");
process.exit(0);
