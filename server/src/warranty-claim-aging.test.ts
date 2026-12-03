import {describe,expect,it} from "vitest";
import {classifyWarrantyClaimAge,summarizeWarrantyClaimAging} from "./warranty-claim-aging.js";
describe("warranty claim ageing intelligence",()=>{
 const now=new Date("2026-12-03T12:00:00.000Z");
 const created=(days:number)=>new Date(now.getTime()-days*86_400_000);
 it("classifies open claim age at exact bucket boundaries",()=>{
  expect(classifyWarrantyClaimAge({createdAt:created(7),status:"submitted",now}).band).toBe("fresh");
  expect(classifyWarrantyClaimAge({createdAt:created(8),status:"submitted",now}).band).toBe("aging");
  expect(classifyWarrantyClaimAge({createdAt:created(15),status:"more_info_required",now}).band).toBe("stale");
  expect(classifyWarrantyClaimAge({createdAt:created(31),status:"submitted",now}).band).toBe("long_open");
 });
 it("treats approved and rejected claims as closed regardless of age",()=>{
  expect(classifyWarrantyClaimAge({createdAt:created(90),status:"approved",now})).toMatchObject({band:"closed",isOpen:false,ageDays:90});
  expect(classifyWarrantyClaimAge({createdAt:created(90),status:"rejected",now}).isOpen).toBe(false);
 });
 it("does not produce negative age for future-dated records",()=>{
  expect(classifyWarrantyClaimAge({createdAt:new Date(now.getTime()+60_000),status:"submitted",now})).toMatchObject({ageDays:0,band:"fresh"});
 });
 it("summarizes open buckets, terminal statuses and oldest open age",()=>{
  const claims=[{createdAt:created(3),status:"submitted"},{createdAt:created(16),status:"more_info_required"},{createdAt:created(45),status:"approved"},{createdAt:created(35),status:"rejected"}];
  expect(summarizeWarrantyClaimAging(claims,now)).toEqual({total:4,open:2,closed:2,buckets:{fresh:1,aging:0,stale:1,long_open:0},byStatus:{submitted:1,more_info_required:1,approved:1,rejected:1},oldestOpenAgeDays:16});
 });
});
