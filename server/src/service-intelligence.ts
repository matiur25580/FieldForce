export type SlaInput={dueAt?:Date|null;status:string;now?:Date};
export function classifySla(input:SlaInput){
 if(!input.dueAt||["completed","cancelled"].includes(input.status))return {state:"not_applicable" as const,minutesLate:0};
 const delta=(input.now??new Date()).getTime()-input.dueAt.getTime();
 return delta>0?{state:"breached" as const,minutesLate:Math.ceil(delta/60000)}:{state:"within_sla" as const,minutesLate:0};
}
export type TechnicianSignals={assigned:number;completed:number;onTime:number;breached:number;loggedMinutes:number};
export function scoreTechnicianPerformance(input:TechnicianSignals){
 if(!input.assigned)return {score:null,band:"no_data" as const,completionRate:null,onTimeRate:null,breachRate:null,loggedHours:0};
 const completionRate=Math.round(input.completed/input.assigned*100);
 const onTimeRate=input.completed?Math.round(input.onTime/input.completed*100):0;
 const breachRate=Math.round(input.breached/input.assigned*100);
 const score=Math.max(0,Math.min(100,Math.round(completionRate*.45+onTimeRate*.35+(100-breachRate)*.2)));
 return {score,band:score>=85?"strong" as const:score>=70?"stable" as const:score>=50?"watch" as const:"critical" as const,completionRate,onTimeRate,breachRate,loggedHours:Math.round(input.loggedMinutes/60*10)/10};
}
