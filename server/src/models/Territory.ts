import {model,Schema} from "mongoose";
const schema=new Schema({organizationId:{type:Schema.Types.ObjectId,ref:"Organization",required:true,index:true},code:{type:String,required:true,trim:true,uppercase:true},name:{type:String,required:true,trim:true,maxlength:100},description:{type:String,trim:true,maxlength:500,default:""},status:{type:String,enum:["active","inactive"],default:"active"},postalCodes:{type:[String],default:[]},timezone:{type:String,default:"UTC"}},{timestamps:true});
schema.index({organizationId:1,code:1},{unique:true});
export const Territory=model("Territory",schema);