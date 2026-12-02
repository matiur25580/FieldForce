import {afterAll,describe,expect,it} from "vitest";
import {createServer,type Server} from "node:http";
import {app} from "./app.js";
let server:Server;let baseUrl:string;
afterAll(()=>server?.close());
describe("FieldForce operations security boundary",()=>{
 it("requires authentication for customer registry reads",async()=>{
  server=createServer(app);await new Promise<void>(resolve=>server.listen(0,resolve));
  const address=server.address();if(!address||typeof address==="string")throw new Error("Test server did not bind");baseUrl=`http://127.0.0.1:${address.port}`;
  const response=await fetch(baseUrl+"/api/v1/operations/customers");
  expect(response.status).toBe(401);expect(await response.json()).toMatchObject({error:{code:"AUTH_REQUIRED"}});
 });
 it("requires authentication for dispatch board reads",async()=>{
  const response=await fetch(baseUrl+"/api/v1/operations/dispatch-board");
  expect(response.status).toBe(401);expect(await response.json()).toMatchObject({error:{code:"AUTH_REQUIRED"}});
 });
 it("requires authentication for operational analytics",async()=>{
  const response=await fetch(baseUrl+"/api/v1/operations/analytics");
  expect(response.status).toBe(401);expect(await response.json()).toMatchObject({error:{code:"AUTH_REQUIRED"}});
 });
 it("requires authentication for parts inventory",async()=>{const response=await fetch(baseUrl+"/api/v1/operations/inventory/parts");expect(response.status).toBe(401);expect(await response.json()).toMatchObject({error:{code:"AUTH_REQUIRED"}});});
 it("requires authentication for equipment maintenance",async()=>{const response=await fetch(baseUrl+"/api/v1/operations/equipment/maintenance");expect(response.status).toBe(401);expect(await response.json()).toMatchObject({error:{code:"AUTH_REQUIRED"}});});
 it("rejects unknown operation routes",async()=>{
  const response=await fetch(baseUrl+"/api/v1/operations/not-a-resource");
  expect(response.status).toBe(401);expect(await response.json()).toMatchObject({error:{code:"AUTH_REQUIRED"}});
 });
});
