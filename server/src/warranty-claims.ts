export const warrantyClaimTransitions:Record<string,string[]>={submitted:["more_info_required","approved","rejected"],more_info_required:["submitted"],approved:[],rejected:[]};
export const isWithinWarranty=(input:{startsAt:Date;endsAt:Date;reportedAt:Date})=>input.reportedAt.getTime()>=input.startsAt.getTime()&&input.reportedAt.getTime()<=input.endsAt.getTime();
export const canReviewWarrantyClaim=(input:{status:string;createdBy:string;actorId:string})=>input.status==="submitted"&&input.createdBy!==input.actorId;
export const isValidWarrantyEvidence=(refs:string[])=>refs.length>=1&&refs.length<=10&&refs.every(ref=>/^(vault|s3|gs):\/\/[A-Za-z0-9._/-]{1,480}$/.test(ref)&&!ref.includes(".."));
