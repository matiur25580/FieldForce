import {describe,expect,it} from "vitest";
import {Membership} from "./models/Membership.js";
import {Technician} from "./models/Technician.js";
import {Territory} from "./models/Territory.js";
describe("tenant data model constraints",()=>{
 it("enforces one membership per user in each organization",()=>{const found=Membership.schema.indexes().some(([keys,options])=>options.unique===true&&keys.organizationId===1&&keys.userId===1);expect(found).toBe(true);});
 it("scopes technician employee codes to an organization",()=>{const found=Technician.schema.indexes().some(([keys,options])=>options.unique===true&&keys.organizationId===1&&keys.employeeCode===1);expect(found).toBe(true);});
 it("scopes territory codes to an organization",()=>{const found=Territory.schema.indexes().some(([keys,options])=>options.unique===true&&keys.organizationId===1&&keys.code===1);expect(found).toBe(true);});
});