import {model,Schema} from "mongoose";
const schema=new Schema({organizationId:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},actorUserId:{type:Schema.Types.ObjectId,ref:"User",required:true},action:{type:String,required:true},resourceType:{type:String,required:true},resourceId:{type:String,default:null},metadata:{type:Schema.Types.Mixed,default:{}}},{timestamps:{createdAt:true,updatedAt:false}});
schema.index({organizationId:1,createdAt:-1});
export const AuditEvent=model("AuditEvent",schema);