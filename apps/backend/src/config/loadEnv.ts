import path from "node:path";
import dotenv from "dotenv";

const backendEnvPath = path.resolve(__dirname, "../../.env");
const rootEnvPath = path.resolve(__dirname, "../../../../.env");

dotenv.config({ path: backendEnvPath });
dotenv.config({ path: rootEnvPath });
