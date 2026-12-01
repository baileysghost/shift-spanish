import {createHash} from 'node:crypto';
import {database} from '../../../lib/cloud';
import {Gemini,schemas,type Kind} from '../../../lib/provider';
export const maxDuration=35;
const fail=(message:string,status:number)=>Response.json({error:message},{status});
async function authorized(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];if(!token)return null;
 const db=database(token);if(!db)return null;
 const {data,error}=await db.auth.getUser(token);if(error||!data.user)return null;
 return (await db.rpc('shift_is_owner')).data===true?db:null;
}
export async function GET(req:Request){const db=await authorized(req);if(!db)return fail('Owner sign-in required.',401);
return Response.json({...((await db.rpc('shift_ai_usage')).data??{}),available:!!(process.env.GEMINI_API_KEY&&process.env.GEMINI_MODEL),model:process.env.GEMINI_MODEL||null});}
export async function POST(req:Request){
 const db=await authorized(req);if(!db)return fail('Sign in as the owner to use Gemini.',401);
 if(Number(req.headers.get('content-length'))>32000)return fail('Entry is too long.',413);
 const body=await req.json().catch(()=>null);if(!body||!Object.hasOwn(schemas,body.kind)||typeof body.input!=='string'||!body.input.trim()||body.input.length>12000)return fail('Enter a shorter phrase or conversation.',400);
 if(!process.env.GEMINI_MODEL||!process.env.GEMINI_API_KEY)return fail('Gemini needs a free-tier key and model. Your saved lessons are available.',503);
 const kind=body.kind as Kind,input=(body.region==="Latin America"?"Prefer broadly understood Latin American Spanish.\n":"Prefer Mexican Spanish as heard in Los Angeles.\n")+body.input.trim();const digest=createHash('sha256').update(JSON.stringify([2,process.env.GEMINI_MODEL,kind,input.normalize().toLowerCase()])).digest('hex');
 const {data,error}=await db.rpc('shift_ai_reserve',{p_digest:digest,p_kind:kind,p_limit:Math.max(0,Math.min(100,Number(process.env.AI_DAILY_LIMIT??25)||0))});
 if(error||!data)return fail('Usage tracking is unavailable. Try again later.',503);
 if(data.cached)return Response.json(data.cached);if(data.limited)return fail('AI request limit reached. Continue with your saved lessons.',429);
 try{const payload=await new Gemini().generate(kind,input);const stored=await db.rpc('shift_ai_finish',{p_event:data.event,p_digest:digest,p_status:'ok',p_payload:payload});if(stored.error)return fail('Could not save the response. Try again later.',503);return Response.json(payload);}
 catch(e){const quota=e instanceof Error&&e.message==='quota';await db.rpc('shift_ai_finish',{p_event:data.event,p_digest:digest,p_status:quota?'quota':'error',p_payload:null});return fail(quota?'Gemini quota reached. Saved lessons are available.':'Gemini could not return a valid lesson. Your saved lessons are available.',quota?429:503);}
}
