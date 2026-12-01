import "dotenv/config";
import {z} from "zod";
const schema=z.object({
 NODE_ENV:z.enum(["development","test","production"]).default("development"),
 PORT:z.coerce.number().int().min(1).max(65535).default(4100),
 CLIENT_ORIGIN:z.string().url().default("http://localhost:5174"),
 MONGODB_URI:z.string().min(1).default("mongodb://127.0.0.1:27017/fieldforce"),
 AUTH_TOKEN_SECRET:z.string().min(32).default("development-only-change-this-secret-before-production-2026"),
 LOG_LEVEL:z.enum(["fatal","error","warn","info","debug"]).default("info")
});
const parsed=schema.safeParse(process.env);
if(!parsed.success){console.error("Invalid environment configuration",parsed.error.flatten().fieldErrors);process.exit(1);}
if(parsed.data.NODE_ENV==="production"&&parsed.data.AUTH_TOKEN_SECRET.startsWith("development-only-")){console.error("AUTH_TOKEN_SECRET must be replaced in production");process.exit(1);}
export const env=parsed.data;