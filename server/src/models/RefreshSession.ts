import {model,Schema} from "mongoose";
const schema=new Schema({userId:{type:Schema.Types.ObjectId,ref:"User",required:true,index:true},organizationId:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},membershipId:{type:Schema.Types.ObjectId,ref:"Membership",required:true},tokenHash:{type:String,required:true,unique:true},expiresAt:{type:Date,required:true},revokedAt:{type:Date,default:null},replacedByHash:{type:String,default:null}},{timestamps:true});
schema.index({expiresAt:1},{expireAfterSeconds:0});
export const RefreshSession=model("RefreshSession",schema);