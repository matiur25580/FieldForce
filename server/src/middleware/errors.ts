import type {ErrorRequestHandler,RequestHandler} from "express";
import {ZodError} from "zod";
export class AppError extends Error{constructor(public statusCode:number,public code:string,message:string){super(message);this.name="AppError";}}
export const notFoundHandler:RequestHandler=(req,res)=>{res.status(404).json({error:{code:"ROUTE_NOT_FOUND",message:"The requested API route was not found",path:req.path}});};
export const errorHandler:ErrorRequestHandler=(error:unknown,_req,res,_next)=>{
 if(error instanceof SyntaxError&&"body" in error){res.status(400).json({error:{code:"INVALID_JSON",message:"Request body must contain valid JSON"}});return;}
 if(error instanceof ZodError){res.status(400).json({error:{code:"VALIDATION_ERROR",message:"Request validation failed",details:error.issues.map(issue=>({path:issue.path.join("."),message:issue.message}))}});return;}
 if(error instanceof AppError){res.status(error.statusCode).json({error:{code:error.code,message:error.message}});return;}
 if(typeof error==="object"&&error!==null&&"code" in error&&(error as {code?:number}).code===11000){res.status(409).json({error:{code:"DUPLICATE_RESOURCE",message:"A resource with this unique identifier already exists"}});return;}
 console.error("Unhandled request error",error);res.status(500).json({error:{code:"INTERNAL_SERVER_ERROR",message:"An unexpected error occurred"}});
};