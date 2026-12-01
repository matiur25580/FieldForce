import {randomBytes,scrypt as scryptCallback,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
const scrypt=promisify(scryptCallback);
export async function hashPassword(password:string):Promise<string>{const salt=randomBytes(16).toString("hex");const key=await scrypt(password,salt,64) as Buffer;return "scrypt$"+salt+"$"+key.toString("hex");}
export async function verifyPassword(password:string,encoded:string):Promise<boolean>{const [scheme,salt,hash]=encoded.split("$");if(scheme!=="scrypt"||!salt||!hash)return false;const key=await scrypt(password,salt,64) as Buffer;const expected=Buffer.from(hash,"hex");return expected.length===key.length&&timingSafeEqual(expected,key);}
