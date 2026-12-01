import {describe,expect,it} from "vitest";
import {hashPassword,verifyPassword} from "./lib/password.js";
import {createRefreshToken,hashRefreshToken,signAccessToken,verifyAccessToken} from "./lib/tokens.js";
describe("credential primitives",()=>{
 it("verifies scrypt password hashes without storing plaintext",async()=>{const encoded=await hashPassword("Correct Horse Battery 2026!");expect(encoded.startsWith("scrypt$")).toBe(true);expect(encoded).not.toContain("Correct Horse");expect(await verifyPassword("Correct Horse Battery 2026!",encoded)).toBe(true);expect(await verifyPassword("incorrect",encoded)).toBe(false);});
 it("signs short-lived access claims and rejects tampering",()=>{const token=signAccessToken({sub:"user-1",org:"org-1",membership:"member-1",role:"owner"});expect(verifyAccessToken(token)).toMatchObject({sub:"user-1",org:"org-1",role:"owner"});const [body,signature]=token.split(".");if(!body||!signature)throw new Error("Malformed test token");expect(verifyAccessToken(body+"."+signature.slice(0,-1)+"x")).toBeNull();});
 it("generates opaque refresh tokens and stores only their digest",()=>{const token=createRefreshToken();expect(token.length).toBeGreaterThan(40);expect(hashRefreshToken(token)).not.toBe(token);expect(hashRefreshToken(token)).toBe(hashRefreshToken(token));});
});