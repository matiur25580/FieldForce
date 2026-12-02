import {createHmac,randomBytes,timingSafeEqual,createHash} from "node:crypto";
import {env} from "../config/env.js";
export type Role="owner"|"admin"|"dispatcher"|"workforce_manager"|"supervisor"|"technician"|"viewer";
export type AccessClaims={sub:string;org:string;membership:string;role:Role;exp:number;iat:number};
const secret=()=>env.AUTH_TOKEN_SECRET;
export function signAccessToken(input:Omit<AccessClaims,"exp"|"iat">):string{const now=Math.floor(Date.now()/1000);const payload={...input,iat:now,exp:now+900};const body=Buffer.from(JSON.stringify(payload)).toString("base64url");const signature=createHmac("sha256",secret()).update(body).digest("base64url");return body+"."+signature;}
export function verifyAccessToken(token:string):AccessClaims|null{const [body,signature,...rest]=token.split(".");if(!body||!signature||rest.length)return null;const expected=createHmac("sha256",secret()).update(body).digest();let supplied:Buffer;try{supplied=Buffer.from(signature,"base64url");}catch{return null;}if(supplied.length!==expected.length||supplied.toString("base64url")!==signature||!timingSafeEqual(supplied,expected))return null;try{const claims=JSON.parse(Buffer.from(body,"base64url").toString()) as AccessClaims;if(!claims.sub||!claims.org||!claims.membership||!claims.role||claims.exp<=Math.floor(Date.now()/1000))return null;return claims;}catch{return null;}}
export function createRefreshToken():string{return randomBytes(48).toString("base64url");}
export function hashRefreshToken(token:string):string{return createHash("sha256").update(token).digest("hex");}
