import {describe,expect,it} from "vitest";
import {Membership} from "./models/Membership.js";
import {Technician} from "./models/Technician.js";
import {Territory} from "./models/Territory.js";
function hasUniqueCompoundIndex(schema:typeof Technician.schema,fields:string[]){return schema.indexes().some(([keys,options])=>options.unique===true&&Object.keys(keys).join(",")===fields.join(","));}
describe("tenant data model constraints",()=>{
 it("enforces one membership per user in each organization",()=>{expect(hasUniqueCompoundIndex(Membership.schema as typeof Technician.schema,["organizationId","userId"])).toBe(true);});
 it("scopes technician employee codes to an organization",()=>{expect(hasUniqueCompoundIndex(Technician.schema,["organizationId","employeeCode"])).toBe(true);});
 it("scopes territory codes to an organization",()=>{expect(hasUniqueCompoundIndex(Territory.schema as typeof Technician.schema,["organizationId","code"])).toBe(true);});
});