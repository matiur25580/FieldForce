export type WarrantyClaimAgingInput={createdAt:Date;status:string;now?:Date};
export type WarrantyClaimAgeBand="fresh"|"aging"|"stale"|"long_open"|"closed";
export function classifyWarrantyClaimAge(input:WarrantyClaimAgingInput){
 const created=input.createdAt.getTime(),now=(input.now??new Date()).getTime();
 const ageDays=Math.max(0,Math.floor((now-created)/86_400_000));
 const closed=["approved","rejected"].includes(input.status);
 const band:WarrantyClaimAgeBand=closed?"closed":ageDays<=7?"fresh":ageDays<=14?"aging":ageDays<=30?"stale":"long_open";
 return {ageDays,band,isOpen:!closed};
}
export function summarizeWarrantyClaimAging(claims:Array<{createdAt:Date;status:string}>,now:Date=new Date()){
 const buckets={fresh:0,aging:0,stale:0,long_open:0};
 const byStatus:Record<string,number>={};
 let open=0,oldestOpenAgeDays=0;
 for(const claim of claims){
  byStatus[claim.status]=(byStatus[claim.status]??0)+1;
  const age=classifyWarrantyClaimAge({createdAt:claim.createdAt,status:claim.status,now});
  if(age.isOpen){open++;buckets[age.band as keyof typeof buckets]++;oldestOpenAgeDays=Math.max(oldestOpenAgeDays,age.ageDays);}
 }
 return {total:claims.length,open,closed:claims.length-open,buckets,byStatus,oldestOpenAgeDays};
}
