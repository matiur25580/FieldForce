export type RecoveryLine={lineId:string;claimedAmountMinor:number;approvedAmountMinor:number;rationale:string};
export const parseMoneyToMinorUnits=(value:string):number|null=>{
 if(typeof value!=="string"||!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value.trim()))return null;
 const [whole,fraction=""]=value.trim().split(".");
 const minor=Number(whole)*100+Number((fraction+"00").slice(0,2));
 return Number.isSafeInteger(minor)?minor:null;
};
export const formatMinorUnits=(value:number)=>Number.isSafeInteger(value)&&value>=0?(value/100).toFixed(2):"";
export const validateLineDecisions=(input:{lines:Array<{lineId:string;claimedAmountMinor:number}>;decisions:RecoveryLine[]})=>{
 if(!input.lines.length||input.lines.length!==input.decisions.length)return {ok:false as const,reason:"Every claim line requires exactly one decision"};
 const ids=new Set(input.lines.map(x=>x.lineId));
 if(ids.size!==input.lines.length||new Set(input.decisions.map(x=>x.lineId)).size!==input.decisions.length)return {ok:false as const,reason:"Line identifiers must be unique"};
 for(const d of input.decisions){
  const line=input.lines.find(x=>x.lineId===d.lineId);
  if(!line||!Number.isSafeInteger(d.approvedAmountMinor)||d.approvedAmountMinor<0||d.approvedAmountMinor>line.claimedAmountMinor||d.rationale.trim().length<5)return {ok:false as const,reason:"Each line needs a valid approved amount and rationale"};
 }
 return {ok:true as const,totalApprovedMinor:input.decisions.reduce((sum,x)=>sum+x.approvedAmountMinor,0)};
};
export const classifyAdjudication=(claimedAmountMinor:number,approvedAmountMinor:number)=>{
 if(!Number.isSafeInteger(claimedAmountMinor)||claimedAmountMinor<=0||!Number.isSafeInteger(approvedAmountMinor)||approvedAmountMinor<0||approvedAmountMinor>claimedAmountMinor)return null;
 if(approvedAmountMinor===0)return "rejected" as const;
 return approvedAmountMinor===claimedAmountMinor?"approved" as const:"partially_approved" as const;
};
export const canAcceptRecoveryReceipt=(input:{approvedAmountMinor:number;receivedAmountMinor:number;receiptAmountMinor:number})=>Number.isSafeInteger(input.receiptAmountMinor)&&input.receiptAmountMinor>0&&input.receivedAmountMinor>=0&&input.approvedAmountMinor>=input.receivedAmountMinor&&input.receiptAmountMinor<=input.approvedAmountMinor-input.receivedAmountMinor;
export const summarizeOutstandingByCurrency=(rows:Array<{currency:string;approvedAmountMinor:number;receivedAmountMinor:number}>)=>{
 const result:Record<string,{approvedMinor:number;receivedMinor:number;outstandingMinor:number}>={};
 for(const row of rows){const item=result[row.currency]??={approvedMinor:0,receivedMinor:0,outstandingMinor:0};item.approvedMinor+=row.approvedAmountMinor;item.receivedMinor+=row.receivedAmountMinor;item.outstandingMinor+=row.approvedAmountMinor-row.receivedAmountMinor;}
 return result;
};
